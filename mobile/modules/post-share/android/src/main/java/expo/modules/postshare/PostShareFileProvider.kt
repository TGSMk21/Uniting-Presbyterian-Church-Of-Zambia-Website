package expo.modules.postshare

import androidx.core.content.FileProvider

// Its own class, so its manifest entry can't clash with other libraries' file providers.
class PostShareFileProvider : FileProvider()
