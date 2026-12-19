<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
# FloPilot on Google Play (closed testing)

Closed testing is Android's TestFlight: testers are added by email (or a
Google Group), can be removed any time, and builds are not public.
The CI (`.github/workflows/flopilot-android.yml`) builds a signed bundle for
Play once the secrets below exist, and uploads it once the service account
exists. Play builds have no end date; the GitHub test APK ends 60 days after
it was built (`src/expiry.js`).

## One-time setup (owner)

1. **Play developer account**: https://play.google.com/console (one-time fee).
2. **Create the app** in Play Console: name FloPilot, package `com.flopilot.app`,
   App / Free (Free can't be changed to Paid later on Play; an app can still
   sell things inside it).
3. **Upload key** (private, never in the repo). On a computer with Java:
   `keytool -genkeypair -v -keystore flopilot-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
   Use the same password for store and key. Keep the file and password backed
   up; don't share them.
4. **GitHub secrets** (repo Settings › Secrets and variables › Actions):
   - `FP_PLAY_UPLOAD_KS_B64`: `base64 -w0 flopilot-upload.jks` (macOS: `base64 -i flopilot-upload.jks`)
   - `FP_PLAY_UPLOAD_KS_PASS`: the password
5. **First upload by hand**: push to `flopilot` (or run the workflow), download
   the `FloPilot-play-aab` artifact from the run (kept 3 days), and in Play
   Console › Testing › Closed testing › create a release and upload it. Opt in
   to Play App Signing when asked (Google keeps the signing key; ours is only
   the upload key).
6. **Testers**: Closed testing › Testers: add emails or a Google Group, copy
   the opt-in link and send it to them. Remove anyone any time.
7. **Automatic uploads**: Google Cloud › create a service account with a JSON
   key; Play Console › Users and permissions › invite the service account's
   email with release rights for FloPilot. Save the JSON as the secret
   `FP_PLAY_SERVICE_ACCOUNT_JSON`. From then on every push to `flopilot`
   uploads a build to closed testing (track "alpha").
8. Before first public listing: store listing, privacy policy (Bluetooth,
   location permission for BLE scanning), content rating, data safety form.

Then: stop pointing testers to the GitHub APK (old ones end on their own).
