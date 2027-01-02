package dev.runningdiary

import android.app.Activity
import android.content.Intent
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class ShareFileArgs {
  lateinit var path: String
}

/** Opens the share menu with a file from the cache folder. Called by src-tauri/src/export.rs. */
@TauriPlugin
class SharePlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun shareFile(invoke: Invoke) {
    try {
      val file = File(invoke.parseArgs(ShareFileArgs::class.java).path)
      val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
      val intent = Intent(Intent.ACTION_SEND)
        .setType("text/plain") // more apps accept this than text/markdown
        .putExtra(Intent.EXTRA_STREAM, uri)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      activity.startActivity(Intent.createChooser(intent, null))
      invoke.resolve()
    } catch (error: Exception) {
      invoke.reject(error.message)
    }
  }
}
