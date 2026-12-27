//! Thin access to the SQLite file. Tables and queries live in TypeScript (src/db).

use std::{
    path::Path,
    sync::{Mutex, MutexGuard},
};

use rusqlite::{params_from_iter, types::ValueRef, Connection};
use serde::Deserialize;
use serde_json::{Map, Value};
use tauri::State;

pub struct Db(Mutex<Connection>);

impl Db {
    pub fn lock(&self) -> Result<MutexGuard<'_, Connection>, String> {
        self.0.lock().map_err(|e| e.to_string())
    }
}

#[derive(Deserialize)]
pub struct Statement {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

pub fn open(path: &Path) -> rusqlite::Result<Db> {
    let connection = Connection::open(path)?;
    connection.pragma_update(None, "journal_mode", "WAL")?;
    connection.pragma_update(None, "foreign_keys", true)?;
    Ok(Db(Mutex::new(connection)))
}

/// Reads rows as a list of { column: value } objects.
#[tauri::command(async)]
pub fn db_query(db: State<Db>, sql: String, params: Vec<Value>) -> Result<Vec<Value>, String> {
    let connection = db.lock()?;
    query(&connection, &sql, &params).map_err(|e| e.to_string())
}

/// Runs all statements, or none of them if one fails.
#[tauri::command(async)]
pub fn db_transaction(db: State<Db>, statements: Vec<Statement>) -> Result<(), String> {
    let mut connection = db.lock()?;
    transaction(&mut connection, &statements).map_err(|e| e.to_string())
}

fn query(connection: &Connection, sql: &str, params: &[Value]) -> rusqlite::Result<Vec<Value>> {
    let mut statement = connection.prepare(sql)?;
    let columns: Vec<String> = statement.column_names().map(str::to_string).collect();
    let rows = statement.query_map(params_from_iter(params.iter().map(to_sql)), |row| {
        let mut object = Map::new();
        for (i, column) in columns.iter().enumerate() {
            let value = match row.get_ref(i)? {
                ValueRef::Null | ValueRef::Blob(_) => Value::Null,
                ValueRef::Integer(n) => n.into(),
                ValueRef::Real(n) => n.into(),
                ValueRef::Text(text) => String::from_utf8_lossy(text).into(),
            };
            object.insert(column.clone(), value);
        }
        Ok(Value::Object(object))
    })?;
    rows.collect()
}

fn transaction(connection: &mut Connection, statements: &[Statement]) -> rusqlite::Result<()> {
    let transaction = connection.transaction()?;
    for Statement { sql, params } in statements {
        if params.is_empty() {
            // Migrations contain several statements at once
            transaction.execute_batch(sql)?;
        } else {
            transaction.execute(sql, params_from_iter(params.iter().map(to_sql)))?;
        }
    }
    transaction.commit()
}

fn to_sql(value: &Value) -> rusqlite::types::Value {
    use rusqlite::types::Value as Sql;
    match value {
        Value::Null => Sql::Null,
        Value::Bool(b) => Sql::Integer(*b as i64),
        Value::Number(n) => match n.as_i64() {
            Some(i) => Sql::Integer(i),
            None => Sql::Real(n.as_f64().unwrap_or(0.0)),
        },
        Value::String(s) => Sql::Text(s.clone()),
        other => Sql::Text(other.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn statement(sql: &str, params: Vec<Value>) -> Statement {
        Statement { sql: sql.into(), params }
    }

    #[test]
    fn a_failed_transaction_changes_nothing() {
        let mut connection = Connection::open_in_memory().unwrap();
        transaction(&mut connection, &[statement("create table a (x not null); create table b (y);", vec![])]).unwrap();
        let insert = "insert into a values (?)";
        transaction(&mut connection, &[statement(insert, vec![json!(1.5)])]).unwrap();
        let result = transaction(
            &mut connection,
            &[statement(insert, vec![json!("two")]), statement(insert, vec![Value::Null])],
        );
        assert!(result.is_err());
        assert_eq!(query(&connection, "select x from a", &[]).unwrap(), vec![json!({ "x": 1.5 })]);
    }
}
