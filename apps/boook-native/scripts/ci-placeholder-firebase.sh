#!/usr/bin/env bash
# Writes placeholder Firebase files so the native modules compile in CI without secrets. Both are in .gitignore. Never used for a store build.
# The iPhone values have the length Firebase asks for (key: A and 38 more), or the app stops when it starts on a Simulator (simulator-look.yml).
set -euo pipefail
cat > google-services.json <<'J'
{"project_info":{"project_number":"000000000000","project_id":"ci-placeholder","storage_bucket":"ci-placeholder.appspot.com"},"client":[{"client_info":{"mobilesdk_app_id":"1:000000000000:android:0000000000000000000000","android_client_info":{"package_name":"ca.boook.app"}},"oauth_client":[],"api_key":[{"current_key":"AIzaCIplaceholder000000000000000000000"}],"services":{"appinvite_service":{"other_platform_oauth_client":[]}}}],"configuration_version":"1"}
J
cat > GoogleService-Info.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>API_KEY</key><string>A00000000000000000000000000000000000000</string>
<key>GCM_SENDER_ID</key><string>000000000000</string>
<key>PLIST_VERSION</key><string>1</string>
<key>BUNDLE_ID</key><string>ca.boook.app</string>
<key>PROJECT_ID</key><string>ci-placeholder</string>
<key>STORAGE_BUCKET</key><string>ci-placeholder.appspot.com</string>
<key>IS_ADS_ENABLED</key><false/><key>IS_ANALYTICS_ENABLED</key><false/><key>IS_APPINVITE_ENABLED</key><false/><key>IS_GCM_ENABLED</key><true/><key>IS_SIGNIN_ENABLED</key><false/>
<key>GOOGLE_APP_ID</key><string>1:000000000000:ios:0000000000000000</string>
</dict></plist>
P
