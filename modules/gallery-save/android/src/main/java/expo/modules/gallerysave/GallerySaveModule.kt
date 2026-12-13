package expo.modules.gallerysave

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val ALBUM = "Nouveau"

internal class GallerySaveException(message: String, cause: Throwable? = null) :
  CodedException(message, cause)

/**
 * Saves an image to the shared gallery without any read permission, so the app needs none of
 * READ_MEDIA_IMAGES / READ_MEDIA_VISUAL_USER_SELECTED / READ_EXTERNAL_STORAGE.
 *
 * API 29+: MediaStore insert with RELATIVE_PATH + IS_PENDING; no permission at all.
 * API 24-28: writes into Pictures/Nouveau and scans it; needs WRITE_EXTERNAL_STORAGE, which the
 * caller must have asked for at runtime (the manifest declares it with maxSdkVersion 28).
 */
class GallerySaveModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("GallerySave")

    AsyncFunction("saveImageAsync") Coroutine { fileUri: String, displayName: String ->
      withContext(Dispatchers.IO) { saveImage(fileUri, displayName) }
    }
  }

  private fun saveImage(fileUri: String, displayName: String): String {
    val source = File(Uri.parse(fileUri).path ?: throw GallerySaveException("Invalid file URI: $fileUri"))
    if (!source.isFile) throw GallerySaveException("Source file does not exist: ${source.name}")

    val name = displayName.ifBlank { source.name }
    val mimeType = mimeTypeOf(name) ?: mimeTypeOf(source.name)
    if (mimeType == null || !mimeType.startsWith("image/")) {
      throw GallerySaveException("Not a saveable image: $name")
    }

    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      saveWithMediaStore(source, name, mimeType)
    } else {
      saveToPicturesDirectory(source, name)
    }
  }

  private fun saveWithMediaStore(source: File, name: String, mimeType: String): String {
    val resolver = context.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Images.Media.DISPLAY_NAME, name)
      put(MediaStore.Images.Media.MIME_TYPE, mimeType)
      put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/$ALBUM")
      put(MediaStore.Images.Media.IS_PENDING, 1)
    }
    val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
      ?: throw GallerySaveException("MediaStore insert returned no URI")

    try {
      val output = resolver.openOutputStream(uri)
        ?: throw GallerySaveException("MediaStore gave no output stream")
      output.use { out -> source.inputStream().use { it.copyTo(out) } }

      val done = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
      resolver.update(uri, done, null, null)
    } catch (e: Exception) {
      // Leave no half-written pending row behind.
      runCatching { resolver.delete(uri, null, null) }
      throw if (e is CodedException) e else GallerySaveException("Could not save image: ${e.message}", e)
    }
    return uri.toString()
  }

  @Suppress("DEPRECATION")
  private fun saveToPicturesDirectory(source: File, name: String): String {
    if (context.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) !=
      PackageManager.PERMISSION_GRANTED
    ) {
      throw GallerySaveException("WRITE_EXTERNAL_STORAGE is not granted")
    }
    val directory = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM)
    if (!directory.isDirectory && !directory.mkdirs()) {
      throw GallerySaveException("Could not create ${directory.path}")
    }

    val destination = uniqueFile(directory, name)
    try {
      source.copyTo(destination)
    } catch (e: IOException) {
      throw GallerySaveException("Could not save image: ${e.message}", e)
    }
    MediaScannerConnection.scanFile(context, arrayOf(destination.path), null, null)
    return Uri.fromFile(destination).toString()
  }

  private fun uniqueFile(directory: File, name: String): File {
    val base = name.substringBeforeLast('.', name)
    val extension = name.substringAfterLast('.', "").let { if (it.isEmpty()) "" else ".$it" }
    var candidate = File(directory, name)
    var index = 1
    while (candidate.exists()) {
      candidate = File(directory, "$base ($index)$extension")
      index++
    }
    return candidate
  }

  private fun mimeTypeOf(name: String): String? {
    val extension = name.substringAfterLast('.', "").lowercase(Locale.ROOT)
    return MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension)
  }
}
