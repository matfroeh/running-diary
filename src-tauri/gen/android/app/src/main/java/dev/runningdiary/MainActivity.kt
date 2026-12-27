package dev.runningdiary

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.core.content.IntentCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Not when Android only recreates the app, otherwise the same file would come again
    val isReopened = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
    if (savedInstanceState == null && !isReopened) saveSharedFiles(intent)

    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // Keep the app clear of the status bar, navigation bar and keyboard
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val space = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or
          WindowInsetsCompat.Type.displayCutout() or
          WindowInsetsCompat.Type.ime()
      )
      view.setPadding(space.left, space.top, space.right, space.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    saveSharedFiles(intent)
  }

  /** Copies files shared by other apps to the folder from which src-tauri/src/shared.rs reads them. */
  private fun saveSharedFiles(intent: Intent) {
    val uris = when (intent.action) {
      Intent.ACTION_SEND ->
        listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
      Intent.ACTION_SEND_MULTIPLE ->
        IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
      else -> return
    }
    val folder = File(cacheDir, "shared").apply { mkdirs() }
    uris.filter { it.scheme == "content" }.forEachIndexed { i, uri ->
      try {
        val name = nameOf(uri).replace(Regex("[^\\w. -]"), "-")
        contentResolver.openInputStream(uri)?.use { input ->
          File(folder, "${System.currentTimeMillis()}$i" + "_$name").outputStream().use { input.copyTo(it) }
        }
      } catch (error: Exception) {
        android.util.Log.e("RunningDiary", "Shared file could not be read", error)
      }
    }
  }

  private fun nameOf(uri: Uri): String =
    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    } ?: "file"
}
