# Downloads

`Jirani-test.apk` is the Android **test** app (signed with the test key, not for the Play Store).
The site build copies it to `/download/Jirani-test.apk`, so testers can install it from
`https://jirani.gladtobuild.tech/download/Jirani-test.apk` without a GitHub account.

It is a copy of the file the "Android test app" workflow publishes to the `android-test`
release. It does not update by itself: after a new build, download the new file from that
release, replace this one and push.

This folder is outside `public/` on purpose, so the file is not packed into the Android app.
