# Publishing the Boook app: the owner's steps

The app is built (apps/boook, release notes in docs/releases/r2a.md). What is left needs the
company's identity, its accounts and its keys, so only you can do it. Do the steps in order; each says where its result
goes. Nothing here goes into the code: keys and files go into GitHub's secrets or the server's env file, never the repository.

| What | Cost | Time |
| --- | --- | --- |
| D-U-N-S number for Almash Inc. | Free | Up to 5 business days (sometimes 14) |
| Apple Developer Program, as an organization | US$99 a year | 1 to 3 days after the D-U-N-S number |
| Google Play Console, as an organization | US$25 once | A few days (identity check) |
| Firebase project (push alerts) | Free | 15 minutes |
| Builds (GitHub Actions, public repository) | Free | About 30 minutes a build |
| Apple review, Google review | Free | Apple 1 to 3 days; Google's first review up to 7 days |

One thing to know first: Apple shows the legal name of the company that enrolls as the app's seller, so the App Store
will show **Almash Inc.** under the app (Apple does not accept a trade name there). Google Play shows the
developer name you type, so it can say **Boook**.

## 1. D-U-N-S number

1. Open Apple's lookup: https://developer.apple.com/enroll/duns-lookup/ and search for Almash Inc. at the
   company's mailing address.
2. Found: note the 9-digit number. Not found: submit the form on the same page; Dun & Bradstreet emails the number.
3. Use the same legal name and address everywhere below, exactly as D&B has them.

## 2. Apple Developer account (US$99 a year)

1. Sign in at https://developer.apple.com/programs/enroll/ with an Apple Account made for the company (use
   rent@boook.ca, with two-factor authentication on). Choose **Organization**.
2. Enter the legal entity name, the D-U-N-S number, boook.ca as the website, and yourself as the person with legal
   authority (Director). Apple may call you to confirm. Pay the US$99.
3. Once approved: https://developer.apple.com/account, **Membership details**: copy the **Team ID** (10 letters and
   numbers). It goes into GitHub as the variable `APP_APPLE_TEAM_ID` (step 6).
4. **Certificates, Identifiers & Profiles**, **Identifiers**, **+**, **App IDs**, **App**: description `Boook`,
   Bundle ID **Explicit** `ca.boook.app`. Tick **Associated Domains** and **Push Notifications**. Register.
5. **Keys**, **+**: name `Boook push`, tick **Apple Push Notifications service (APNs)**, Configure: **Sandbox &
   Production**. Register, then **Download** the `.p8` file (only once) and note its **Key ID**. It goes to Firebase
   (step 4). Keep the file in your password manager.
6. https://appstoreconnect.apple.com, **Apps**, **+**, **New App**: iOS, name `Boook`, primary language **English
   (Canada)**, bundle ID `ca.boook.app`, SKU `boook-ios`, **Full Access**.
7. **Users and Access**, **Integrations**, **App Store Connect API**, **Team Keys**, **+**: name `GitHub builds`, access
   **Admin** (Admin lets the build make its own signing certificate, so there is nothing else to sign). **Download** the
   `.p8` (only once), and copy the **Key ID** and the **Issuer ID** shown above the list. All three go into GitHub
   (step 6). iPhone signing needs nothing more: the build signs itself with this key.

## 3. Google Play Console (US$25 once)

1. https://play.google.com/console/signup with the company Google account (rent@boook.ca). Choose
   **An organization**; enter the D-U-N-S number, developer name `Boook`, contact email contact@boook.ca,
   website https://boook.ca and the public phone. Google checks your identity as the company's representative (photo
   ID). Pay the US$25.
2. **Create app**: name `Boook`, default language **English (Canada), en-CA**, **App**, **Free**, accept the
   declarations.
3. The very first build is uploaded by hand (step 7). Then **Test and release**, **App integrity**, **App signing**:
   copy the **SHA-256 certificate fingerprint** of the **App signing key** and of the **Upload key**. Both go into GitHub
   as the variable `APP_ANDROID_CERT_SHA256`, separated by a comma (step 6). They let links to boook.ca open the app.
4. Optional, so later builds upload themselves: https://console.cloud.google.com, the project Play made (or any),
   **IAM & Admin**, **Service accounts**, **Create**, name `play-uploads`, no roles; **Keys**, **Add key**, **JSON**. In
   Play Console, **Users and permissions**, **Invite new users**, the service account's email, app permission
   **Release to testing tracks** for Boook. The JSON file's whole text is the GitHub secret
   `PLAY_SERVICE_ACCOUNT_JSON` (step 6). Without it, each Android build waits as a file for you to upload.

## 4. Firebase (push alerts, free)

1. https://console.firebase.google.com with the company Google account, **Create a project**, name `Boook`. Google
   Analytics: **off** (not needed, and it would add tracking to the privacy labels).
2. **Add app**, **Android**: package `ca.boook.app`, nickname `Boook Android`. Download
   `google-services.json`. Skip the SDK steps (the app has them).
3. **Add app**, **Apple**: bundle ID `ca.boook.app`, nickname `Boook iOS`. Download
   `GoogleService-Info.plist`. Skip the SDK steps.
4. **Project settings**, **Cloud Messaging**, **Apple app configuration**, **APNs Authentication Key**, **Upload**: the
   `.p8` from step 2.5, its Key ID, and the Team ID.
5. **Project settings**, **Service accounts**, **Generate new private key**: a JSON file. This is the key that sends the
   alerts. Add its whole text to the server's env file as `FCM_SERVICE_ACCOUNT` (step 6). Keep the file in your
   password manager and delete the download.

## 5. Android upload key (you make it; it never goes into the code)

On your Mac (Java's `keytool` comes with Android Studio, or `brew install openjdk`):

```
keytool -genkeypair -v -keystore boook-upload.jks -alias boook-upload -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Boook, O=Almash Inc., L=Toronto, ST=Ontario, C=CA"
```

It asks for a password twice: use a long one and save it, with the `.jks` file, in your password manager. Google signs
the published app with its own key (Play App Signing); this one only proves uploads come from you. If it is ever lost,
Google can reset it from Play Console, App integrity.

## 6. Where each secret goes

Files are added as base64 text. On a Mac: `base64 -i <file> | pbcopy` copies it (then paste). On Windows PowerShell:
`[Convert]::ToBase64String([IO.File]::ReadAllBytes("<file>")) | Set-Clipboard`.

**GitHub**, repository boook/boook, **Settings**, **Secrets and variables**, **Actions**:

| Name | Kind | Value |
| --- | --- | --- |
| `APP_APPLE_TEAM_ID` | Variable | The Team ID (step 2.3) |
| `APP_ANDROID_CERT_SHA256` | Variable | The two SHA-256 fingerprints, comma separated (step 3.3) |
| `ASC_KEY_ID` | Secret | The App Store Connect API key's Key ID (step 2.7) |
| `ASC_ISSUER_ID` | Secret | Its Issuer ID (step 2.7) |
| `ASC_KEY_P8` | Secret | The whole text of its `.p8` file (open it in TextEdit) |
| `FIREBASE_IOS_PLIST_B64` | Secret | `GoogleService-Info.plist` in base64 (step 4.3) |
| `FIREBASE_ANDROID_JSON_B64` | Secret | `google-services.json` in base64 (step 4.2) |
| `ANDROID_UPLOAD_KEYSTORE_B64` | Secret | `boook-upload.jks` in base64 (step 5) |
| `ANDROID_KEYSTORE_PASSWORD` | Secret | Its password |
| `ANDROID_KEY_ALIAS` | Secret | `boook-upload` |
| `ANDROID_KEY_PASSWORD` | Secret | The same password |
| `PLAY_SERVICE_ACCOUNT_JSON` | Secret, optional | The Play uploads service account JSON (step 3.4) |

**The server's env file** for Boook (`/opt/almash/apps/boook/.env`, through the deploy secrets): `FCM_SERVICE_ACCOUNT` with the whole JSON on one line (or in base64), `APP_APPLE_TEAM_ID` with the ten character Team ID and `APP_ANDROID_CERT_SHA256` with the app signing certificate's fingerprint from the Play Console. Then deploy once.


Then run a deploy (Actions, **ci**, Run workflow, deploy on). It turns alerts on in the app and serves
`boook.ca/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` (the files that let email and
text links open the app). Run it again after you add `APP_ANDROID_CERT_SHA256` in step 3.3.

## 7. Build, test, publish

1. Actions, **apps**, **Run workflow**: platform `both`, version `1.0.0`, upload on. About 30 minutes. A platform whose
   secrets are missing is skipped with a note at the top of the run.
2. iPhone: the build appears in App Store Connect, **TestFlight**, after about 15 minutes of processing. Add yourself and
   the team as internal testers and install TestFlight on your phones.
3. Android, the first time: download the `.aab` from the run's **Artifacts**. Play Console, **Test and release**,
   **Testing**, **Internal testing**, **Create new release**, upload it, add yourself and the team as testers, roll out.
   Then do step 3.3 and the deploy. Later builds upload themselves if `PLAY_SERVICE_ACCOUNT_JSON` is set.
4. Try on both phones: sign in and allow alerts when the phone asks; Your stays, **App lock** on, close the app for 5
   minutes, Face ID or fingerprint opens it; a photo with the camera; a link from a Boook email opens the app;
   airplane mode shows the offline screen with **Try again**; Your stays shows **Delete my account**.
5. Fill the listings from apps/boook-native/store and docs/apps/store-listing.md (texts, privacy answers, content rating,
   screenshots, review notes and the reviewer's sign-in), then **Submit for review** in App Store Connect and **Send for
   review** (Production) in Play Console.

Every later release of the website reaches the app at once. A new store build is needed only when the app's own parts
change (a plugin, the icon, the version); run **apps** again with a higher version.
