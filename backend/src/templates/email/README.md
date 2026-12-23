# Supabase Auth Email Templates

These Bahasa Indonesia HTML templates ensure `signInWithOtp` sends a 6-digit OTP code (`{{ .Token }}`) with a fallback sign-in link (`{{ .ConfirmationURL }}`).

## Manual Setup via Supabase Dashboard

1. Open **Authentication -> Providers -> Email** and ensure **Email OTP Length** is set to `6`.
2. Open **Authentication -> Email Templates -> Magic link or OTP** (existing confirmed users):
   - Subject: `Kode masuk Artha Anda`
   - Body: paste contents of `magic-link-otp.html`
3. Open **Authentication -> Email Templates -> Confirm sign up** (new or unconfirmed users):
   - Subject: `Konfirmasi akun Artha Anda`
   - Body: paste contents of `confirm-signup-otp.html`

## Deployment via Supabase CLI (Outside Repo)

Do not commit `supabase/config.jsonc` or `supabase/config.toml` to the repository so remote SMTP, OAuth, and `site_url` settings are not accidentally overwritten. To push only the email templates from a temporary directory outside the repo:

1. Copy both HTML files into a temporary directory alongside a minimal `supabase/config.jsonc` containing only `auth.email.template.confirmation` and `auth.email.template.magic_link`:

```jsonc
{
  "auth": {
    "email": {
      "template": {
        "confirmation": {
          "subject": "Konfirmasi akun Artha Anda",
          "content_path": "./confirm-signup-otp.html"
        },
        "magic_link": {
          "subject": "Kode masuk Artha Anda",
          "content_path": "./magic-link-otp.html"
        }
      }
    }
  }
}
```

2. Run `supabase config push --project-ref <project-ref>` from that temporary directory after reviewing the diff.
