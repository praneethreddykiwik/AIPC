/** Tables for role invitations and the phase 3 features. Added to the main schema in db.ts. */
export const phase3Tables = ['role_asks', 'signups', 'mentors', 'pairs', 'pair_notes', 'lessons', 'learned', 'policies', 'evidence', 'providers', 'companies', 'refunds', 'tickets', 'thanks'];
export const phase3Schema = `
-- An invitation comes from the team. A request comes from the person. Neither gives any right until the other side agrees.
CREATE TABLE IF NOT EXISTS role_asks(id serial PRIMARY KEY, kind text NOT NULL CHECK(kind IN('invite','request')), email text NOT NULL, role text NOT NULL, chapter_id int REFERENCES chapters, subject text NOT NULL DEFAULT '', credential text NOT NULL DEFAULT '', role_ends timestamptz, why text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN('open','accepted','refused','cancelled')), note text NOT NULL DEFAULT '', by_id int REFERENCES users, decided_by int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL, decided_at timestamptz);
CREATE INDEX IF NOT EXISTS role_asks_email ON role_asks(email) WHERE status='open';
-- A private question its owner chose to show to members, without their name. Their replies carry the mark too.
ALTER TABLE talks ADD COLUMN IF NOT EXISTS question_id int REFERENCES questions ON DELETE SET NULL, ADD COLUMN IF NOT EXISTS asker bool NOT NULL DEFAULT false;
-- The open community uses the same table. held: several reports took it out of sight until the office reads it. reply_to: the message it answers.
ALTER TABLE talks ADD COLUMN IF NOT EXISTS open bool NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS held bool NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS reply_to int REFERENCES talks ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS talks_open ON talks(id) WHERE open AND parent_id IS NULL;
CREATE INDEX IF NOT EXISTS talks_reply ON talks(reply_to) WHERE reply_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS talks_author ON talks(author_id, created_at);
CREATE TABLE IF NOT EXISTS thanks(talk_id int NOT NULL REFERENCES talks ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(talk_id, user_id));
CREATE INDEX IF NOT EXISTS thanks_user ON thanks(user_id);
-- The name and badge a person chose for the open community.
ALTER TABLE users ADD COLUMN IF NOT EXISTS handle text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS badge bool NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS users_handle ON users(lower(handle)) WHERE handle<>'';
-- Someone without an account can show a question too, so a topic may have no author.
ALTER TABLE talks ALTER COLUMN author_id DROP NOT NULL;
CREATE TABLE IF NOT EXISTS tickets(id serial PRIMARY KEY, ref text UNIQUE NOT NULL, kind text NOT NULL, topic text NOT NULL DEFAULT '', name text NOT NULL, email text NOT NULL, phone text NOT NULL DEFAULT '', body text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN('open','closed')), reply text NOT NULL DEFAULT '', handled_by int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS tickets_open ON tickets(status, id);
CREATE UNIQUE INDEX IF NOT EXISTS one_talk_per_question ON talks(question_id) WHERE question_id IS NOT NULL;
-- Events people can sign up for. places 0 means no limit.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS signup bool NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS places int NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS photo text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS signups(id serial PRIMARY KEY, post_id int NOT NULL REFERENCES posts ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, status text NOT NULL DEFAULT 'going' CHECK(status IN('going','waiting','cancelled')), needs text NOT NULL DEFAULT '', came bool, told_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(post_id, user_id));
CREATE INDEX IF NOT EXISTS signups_user ON signups(user_id);
CREATE TABLE IF NOT EXISTS mentors(user_id int PRIMARY KEY REFERENCES users ON DELETE CASCADE, subject text NOT NULL, about text NOT NULL, places int NOT NULL DEFAULT 1, status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','approved','refused','paused')), note text NOT NULL DEFAULT '', by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pairs(id serial PRIMARY KEY, mentor_id int NOT NULL REFERENCES users ON DELETE CASCADE, learner_id int NOT NULL REFERENCES users ON DELETE CASCADE, goal text NOT NULL, status text NOT NULL DEFAULT 'asked' CHECK(status IN('asked','active','declined','ended')), created_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_pair ON pairs(mentor_id, learner_id) WHERE status IN('asked','active');
CREATE INDEX IF NOT EXISTS pairs_learner ON pairs(learner_id);
CREATE TABLE IF NOT EXISTS pair_notes(id serial PRIMARY KEY, pair_id int NOT NULL REFERENCES pairs ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pair_notes_pair ON pair_notes(pair_id, id);
CREATE TABLE IF NOT EXISTS lessons(id serial PRIMARY KEY, topic text NOT NULL, title text NOT NULL, summary text NOT NULL, body text NOT NULL, sources text NOT NULL DEFAULT '', minutes int NOT NULL DEFAULT 5, status text NOT NULL DEFAULT 'waiting' CHECK(status IN('waiting','live','off')), by_id int REFERENCES users, checked_by int REFERENCES users, note text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS learned(user_id int NOT NULL REFERENCES users ON DELETE CASCADE, lesson_id int NOT NULL REFERENCES lessons ON DELETE CASCADE, done_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id, lesson_id));
-- One open topic, such as a new bill. The summary and what happened next are written later.
CREATE TABLE IF NOT EXISTS policies(id serial PRIMARY KEY, title text NOT NULL, question text NOT NULL, background text NOT NULL, sources text NOT NULL DEFAULT '', closes_at timestamptz NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','open','closed')), summary text NOT NULL DEFAULT '', summary_by int REFERENCES users, summary_ok int REFERENCES users, outcome text NOT NULL DEFAULT '', outcome_link text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS evidence(id serial PRIMARY KEY, policy_id int NOT NULL REFERENCES policies ON DELETE CASCADE, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, body text NOT NULL, sources text NOT NULL DEFAULT '', interest text NOT NULL, status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','shown','refused')), note text NOT NULL DEFAULT '', by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(policy_id, user_id));
-- Help outside AIPC. Each one is checked by two people and leaves the list by itself when the check runs out.
CREATE TABLE IF NOT EXISTS providers(id serial PRIMARY KEY, name text NOT NULL, kind text NOT NULL, subject text NOT NULL, state text NOT NULL DEFAULT '', what text NOT NULL, cost text NOT NULL, url text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', conflict text NOT NULL, checked text NOT NULL, review_due timestamptz NOT NULL, status text NOT NULL DEFAULT 'waiting' CHECK(status IN('waiting','live','off')), off_why text NOT NULL DEFAULT '', by_id int REFERENCES users, checked_by int REFERENCES users, told_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS companies(id serial PRIMARY KEY, user_id int NOT NULL REFERENCES users ON DELETE CASCADE, name text NOT NULL, reg text NOT NULL, website text NOT NULL DEFAULT '', job text NOT NULL, kind text NOT NULL, offer text NOT NULL, status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','approved','refused','ended')), public_note text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '', by_id int REFERENCES users, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz, ends_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_company ON companies(user_id) WHERE status IN('sent','approved');
-- Finance desk. A payment is matched with the bank statement by one person. A refund needs two.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS bank_ref text NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS matched_by int REFERENCES users, ADD COLUMN IF NOT EXISTS matched_at timestamptz;
CREATE TABLE IF NOT EXISTS refunds(id serial PRIMARY KEY, payment_id int UNIQUE NOT NULL REFERENCES payments ON DELETE CASCADE, reason text NOT NULL, asked_by int NOT NULL REFERENCES users, status text NOT NULL DEFAULT 'asked' CHECK(status IN('asked','agreed','refused')), decided_by int REFERENCES users, note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
`;
