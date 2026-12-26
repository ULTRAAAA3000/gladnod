-- Keyed hash of the sign-up network and a flag for hosting/VPN/Tor networks. Used only to keep the New Year gift
-- to one per network and out of reach of scripted sign-ups. Cleared two weeks after the gift ends.
ALTER TABLE users ADD COLUMN signup_net TEXT;
ALTER TABLE users ADD COLUMN signup_flag TEXT;
CREATE INDEX users_signup_net ON users(signup_net) WHERE signup_net IS NOT NULL;
