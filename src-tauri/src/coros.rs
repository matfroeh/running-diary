//! What the web view cannot do itself for COROS: call its server and receive the result of the login.
//! The logic is in TypeScript (src/coros).

use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Write},
    net::{TcpListener, TcpStream},
    sync::Mutex,
    time::{Duration, Instant},
};

use base64::{prelude::BASE64_STANDARD, Engine};
use reqwest::{redirect::Policy, Client, Url};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

type Result<T> = std::result::Result<T, String>;

const LOGIN_TIMEOUT: Duration = Duration::from_secs(10 * 60);

#[derive(Serialize)]
pub struct HttpResponse {
    status: u16,
    headers: HashMap<String, String>,
    /// Base64, as FIT files are not text
    body: String,
}

/// Only COROS can be called, always encrypted.
fn is_coros(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|host| host.ends_with(".coros.com"))
}

fn coros_url(url: &str) -> Result<Url> {
    Url::parse(url).ok().filter(is_coros).ok_or_else(|| format!("Unexpected address: {url}"))
}

#[tauri::command]
pub async fn coros_http(
    method: String,
    url: String,
    headers: HashMap<String, String>,
    body: Option<String>,
) -> Result<HttpResponse> {
    let url = coros_url(&url)?;
    let policy = Policy::custom(|attempt| {
        if is_coros(attempt.url()) && attempt.previous().len() < 5 { attempt.follow() } else { attempt.stop() }
    });
    let client = Client::builder().timeout(Duration::from_secs(45)).redirect(policy).build().map_err(text)?;
    let method = method.parse().map_err(text)?;

    let mut request = client.request(method, url);
    for (name, value) in headers {
        request = request.header(name, value);
    }
    let response = request.body(body.unwrap_or_default()).send().await.map_err(|_| "COROS cannot be reached")?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect();
    let content = response.bytes().await.map_err(|_| "The connection to COROS was interrupted")?;
    Ok(HttpResponse { status, headers, body: BASE64_STANDARD.encode(content) })
}

/// Waits for the browser to come back from the login. Only reachable from this device.
#[derive(Default)]
pub struct Login(Mutex<Option<TcpListener>>);

/// Returns the port to which COROS must send the browser after the login.
#[tauri::command]
pub fn coros_login_listen(login: State<Login>) -> Result<u16> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(text)?;
    listener.set_nonblocking(true).map_err(text)?;
    let port = listener.local_addr().map_err(text)?.port();
    *login.0.lock().map_err(text)? = Some(listener);
    Ok(port)
}

#[tauri::command]
pub fn coros_login_open(app: AppHandle, url: String) -> Result<()> {
    app.opener().open_url(coros_url(&url)?, None::<&str>).map_err(text)
}

#[tauri::command]
pub fn coros_login_cancel(login: State<Login>) -> Result<()> {
    *login.0.lock().map_err(text)? = None;
    Ok(())
}

/// Returns the part of the address after "?", which contains the result of the login.
#[tauri::command(async)]
pub fn coros_login_wait(login: State<Login>) -> Result<String> {
    let start = Instant::now();
    while start.elapsed() < LOGIN_TIMEOUT {
        let connection = match &*login.0.lock().map_err(text)? {
            None => return Err("Login cancelled".into()),
            Some(listener) => listener.accept().ok(),
        };
        if let Some(query) = connection.and_then(|(stream, _)| answer(stream)) {
            *login.0.lock().map_err(text)? = None;
            return Ok(query);
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    *login.0.lock().map_err(text)? = None;
    Err("The login took too long".into())
}

fn answer(mut stream: TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    let mut line = String::new();
    BufReader::new(&stream).read_line(&mut line).ok()?;
    let query = line.strip_prefix("GET /callback?").and_then(|rest| rest.split(' ').next()).map(str::to_string);

    let (status, message) = match query {
        Some(_) => ("200 OK", "Done. You can close this page and go back to Running Diary."),
        None => ("404 Not Found", "Not found"),
    };
    let page = format!(
        "<!doctype html><meta name=viewport content='width=device-width'><p style='font:20px sans-serif;padding:24px'>{message}"
    );
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    );
    query
}

fn text(error: impl ToString) -> String {
    error.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn only_allows_coros() {
        assert!(coros_url("https://mcpeu.coros.com/mcp").is_ok());
        for url in ["http://mcpeu.coros.com/", "https://coros.com.example.org/", "https://evilcoros.com/", "file:///etc/passwd"] {
            assert!(coros_url(url).is_err(), "{url}");
        }
    }

    #[test]
    fn receives_the_result_of_the_login() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let mut results = vec![];
        for path in ["/favicon.ico", "/callback?code=a%20b&state=c"] {
            let browser = std::thread::spawn(move || {
                let mut stream = TcpStream::connect(address).unwrap();
                write!(stream, "GET {path} HTTP/1.1\r\n\r\n").unwrap();
                let mut page = String::new();
                let _ = stream.read_to_string(&mut page);
                page
            });
            results.push(answer(listener.accept().unwrap().0));
            browser.join().unwrap();
        }
        assert_eq!(results, [None, Some("code=a%20b&state=c".to_string())]);
    }
}
