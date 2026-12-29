package com.librestatic.mibbeacon

import android.content.Context
import android.view.View
import android.view.ViewParent
import com.facebook.react.BaseReactPackage
import com.facebook.react.ViewManagerOnDemandReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.views.scroll.ReactHorizontalScrollView
import com.facebook.react.views.scroll.ReactHorizontalScrollViewManager
import com.facebook.react.views.scroll.ReactScrollView
import com.facebook.react.views.scroll.ReactScrollViewManager

/**
 * Lets Tab and Shift+Tab leave a scroll view.
 *
 * When the next control is outside a scroll view, React Native looks for another one inside it, to
 * reach rows that are detached while they are off the screen. That search compares positions and
 * also accepts controls that come before the current one, so the focus goes round inside the
 * scroll view and never gets out. Here Tab follows the order of Android instead. Lists have to keep
 * their rows attached for this (`removeClippedSubviews={false}`), or Tab skips the hidden ones.
 *
 * This package has to come first in the list: React Native uses the first view manager it finds.
 */
class KeyboardScrollPackage : BaseReactPackage(), ViewManagerOnDemandReactPackage {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? = null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider { emptyMap() }

  override fun getViewManagerNames(reactContext: ReactApplicationContext): Collection<String> =
      listOf(ReactScrollViewManager.REACT_CLASS, ReactHorizontalScrollViewManager.REACT_CLASS)

  override fun createViewManager(
      reactContext: ReactApplicationContext,
      viewManagerName: String,
  ): ViewManager<*, *>? =
      when (viewManagerName) {
        ReactScrollViewManager.REACT_CLASS -> KeyboardScrollViewManager()
        ReactHorizontalScrollViewManager.REACT_CLASS -> KeyboardHorizontalScrollViewManager()
        else -> null
      }
}

private class KeyboardScrollViewManager : ReactScrollViewManager() {
  override fun createViewInstance(context: ThemedReactContext): ReactScrollView =
      KeyboardScrollView(context)
}

private class KeyboardHorizontalScrollViewManager : ReactHorizontalScrollViewManager() {
  override fun createViewInstance(context: ThemedReactContext): ReactHorizontalScrollView =
      KeyboardHorizontalScrollView(context)
}

private class KeyboardScrollView(context: Context) : ReactScrollView(context) {
  override fun focusSearch(focused: View, direction: Int): View? =
      if (isTab(direction)) parent.tabSearch(focused, direction)
      else super.focusSearch(focused, direction)
}

private class KeyboardHorizontalScrollView(context: Context) : ReactHorizontalScrollView(context) {
  override fun focusSearch(focused: View, direction: Int): View? =
      if (isTab(direction)) parent.tabSearch(focused, direction)
      else super.focusSearch(focused, direction)
}

private fun isTab(direction: Int) =
    direction == View.FOCUS_FORWARD || direction == View.FOCUS_BACKWARD

/** What a plain Android view group does: the search belongs to the root of the window. */
private fun ViewParent?.tabSearch(focused: View, direction: Int): View? =
    this?.focusSearch(focused, direction)
