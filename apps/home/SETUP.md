# Firebase setup (one time, ~5 minutes)

Gallery and Music read from Firebase Storage. Until the steps below are done the
site works fine — those two sections just say "Nothing here yet."

## 1. Enable Storage

Firebase console → **Build → Storage → Get started**. Pick any region (it cannot
be changed later). The free tier gives 5 GB.

## 2. Create your admin account

Firebase console → **Build → Authentication → Get started** → enable the
**Email/Password** provider.

Then **Users → Add user**:

- Email: `eunupark@eunupark.com`
- Password: the one you want to type at the upload gate

This is the only place the password lives. It is never written into the code, so
it does not end up in the public GitHub repo.

## 3. Lock the bucket down

Storage → **Rules** tab, replace everything with:

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null
                   && request.auth.token.email == 'eunupark@eunupark.com'
                   && request.resource.size < 300 * 1024 * 1024;
    }
  }
}
```

Anyone may view your photos and music. Only that one signed-in account may add
or change anything. **This rule — not the password box — is what actually
protects the bucket.**

## 4. Paste your config

Firebase console → **Project settings → General → Your apps**. If there is no web
app yet, add one (the `</>` icon). Copy the `firebaseConfig` values into
`firebase-config.js`.

Those values are safe to commit — they identify the project, they do not grant
access. The rules above do the protecting.

## 5. Authorize your domain

Authentication → **Settings → Authorized domains** → add `eunupark.com` (and the
`*.vercel.app` domain if you want uploads to work from previews). `localhost` is
already allowed.

## Using it

The upload button is the small faint dot in the bottom-right corner. Click it,
type the password, then choose Gallery or Music and pick files. Gallery takes
photos and video; Music takes an audio file plus optional cover art. You can
select several files at once.
