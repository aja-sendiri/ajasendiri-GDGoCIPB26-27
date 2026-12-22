# Supabase Auth Email Templates

Paste these HTML templates into your Supabase Dashboard so `signInWithOtp` sends a 6-digit OTP code (with a fallback sign-in link at the bottom):

1. Open **Authentication -> Providers -> Email** and make sure **Email OTP Length** is set to `6`.
2. Open **Authentication -> Email Templates -> Magic link or OTP** (used for existing confirmed users):
   - Subject: `Your Artha sign-in code`
   - Body: paste contents of `magic-link-otp.html`
3. Open **Authentication -> Email Templates -> Confirm sign up** (used for new or unconfirmed users):
   - Subject: `Confirm your Artha account`
   - Body: paste contents of `confirm-signup-otp.html`
