package expo.modules.postshare

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class NoScreenException : CodedException("The app isn't on the screen, so it can't share now.")

class NotSharableException : CodedException("Only a picture the app has just saved can be shared.")

class PostShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("UpczPostShare")

    AsyncFunction("share") { file: String, mimeType: String, text: String, title: String, app: String ->
      val activity = appContext.currentActivity ?: throw NoScreenException()
      val send = Intent(Intent.ACTION_SEND).apply {
        type = mimeType
        if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
      }
      if (file.isNotEmpty()) {
        val path = Uri.parse(file).path ?: throw NotSharableException()
        val picture = File(path).canonicalFile
        val folder = File(activity.cacheDir, "post-share").canonicalFile
        // Only the pictures this app saved for sharing, never any other file.
        if (picture.parentFile != folder || !picture.isFile) throw NotSharableException()
        val lent = FileProvider.getUriForFile(activity, "${activity.packageName}.UpczPostShareProvider", picture)
        send.putExtra(Intent.EXTRA_STREAM, lent)
        send.clipData = ClipData.newRawUri("", lent)
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      var opened = "menu"
      if (app.isNotEmpty()) {
        try {
          activity.startActivity(Intent(send).setPackage(app))
          opened = "app"
        } catch (_: ActivityNotFoundException) {
          // Not installed: the share menu below lets them choose.
        }
      }
      if (opened == "menu") {
        val menu = Intent.createChooser(send, title)
        if (file.isNotEmpty()) menu.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.startActivity(menu)
      }
      opened
    }.runOnQueue(Queues.MAIN)
  }
}
