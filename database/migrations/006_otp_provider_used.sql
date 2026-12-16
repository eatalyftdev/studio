-- Track which messaging provider delivered each OTP (reawap | meta | smspro).
ALTER TABLE otp_requests
  ADD COLUMN provider_used TEXT NULL
  AFTER delivery_status;
