# Focusly Achieve — native widgets (phone) + desktop widget

Everything here is first-party: no KWGT, no Scriptable, no third-party widget app.
The widgets read your own private live feed (`widget-feed`) from your account.

Get your token: Focusly Achieve → **Widgets** → copy the token part of your feed link.

---

## 1. Phone (Capacitor)

```bash
# after exporting to GitHub and pulling locally
npm install
npx cap add android      # and/or: npx cap add ios
npm run build
npx cap sync
```

### Android home-screen widget
1. Copy `native/android/FocuslyWidgetProvider.kt` to
   `android/app/src/main/java/app/lovable/focusly/widget/`.
2. Copy `native/android/focusly_widget.xml` to `android/app/src/main/res/layout/`.
3. Copy `native/android/focusly_widget_info.xml` to `android/app/src/main/res/xml/`.
4. Add the `<receiver>` block and the WorkManager dependency shown in
   `focusly_widget_info.xml`.
5. `npx cap run android`, then long-press the home screen → Widgets → **Focusly Achieve**.
6. Store the token once: in the app shell, `SharedPreferences("focusly_widget")` key
   `feed_token` (or paste it in the app's Widgets screen once the bridge plugin is added).

### iOS home-screen widget
1. `npx cap add ios && npx cap sync && npx cap open ios`.
2. In Xcode: File → New → Target → **Widget Extension**, name it `FocuslyWidget`.
3. Replace the generated Swift file with `native/ios/FocuslyWidget.swift`.
4. Add App Group `group.app.lovable.focusly` to both the app target and the widget target.
5. Save the token to that group's `UserDefaults` under `feedToken`.
6. Run on device, long-press home screen → **+** → Focusly Achieve.

---

## 2. Laptop / desktop (Electron)

```bash
npm install
npm run desktop            # runs the app + always-on-top widget window
npm run desktop:package    # builds a distributable in electron-release/
```

The widget window is frameless, transparent, always on top, remembers its position,
and refreshes every minute. Use the tray menu to show/hide it or toggle always-on-top.
First launch asks for your widget token once.

Point it at a different deployment with `FOCUSLY_URL=https://your-domain npm run desktop`.
