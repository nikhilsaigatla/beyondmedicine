import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
process.on("uncaughtException", (e) => {
  console.error(e.message);
  process.exit(1);
});
const db = new PGlite();
// Minimal Supabase-managed schemas. Application migrations run unchanged.
await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE SCHEMA storage;
 CREATE TABLE auth.users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text,raw_user_meta_data jsonb DEFAULT '{}',created_at timestamptz DEFAULT now());
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claim.role',true),''),current_user) $$;
 CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bucket_id text,name text,owner uuid);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
 GRANT USAGE ON SCHEMA public,auth,storage TO authenticated,anon,service_role;
 GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated;
 CREATE PUBLICATION supabase_realtime;
 -- Hosted Supabase grants public tables/functions by default. Validate that our
 -- explicit revokes and policies remain safe under those defaults.
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
`);
for (const name of (await readdir("supabase/migrations"))
  .filter((n) => n.endsWith(".sql"))
  .sort()) {
  try {
    if (name === "20261229000000_portal_member_experience.sql") {
      await db.exec(`
        INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
        ('90000000-0000-4000-8000-000000000001','legacy-google@example.org','{"avatar_url":"https://lh3.googleusercontent.com/provider-photo"}'),
        ('90000000-0000-4000-8000-000000000002','legacy-upload@example.org','{}');
        UPDATE profiles SET avatar_url='https://example.supabase.co/storage/v1/object/public/leadership-photos/profiles/90000000-0000-4000-8000-000000000002/photo.png' WHERE id='90000000-0000-4000-8000-000000000002';
      `);
    }
    if (name === "20261231030000_link_seeded_leadership_profiles.sql") {
      await db.exec(`
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('94000000-0000-4000-8000-000000000003', 'founder-test@example.org', '{"full_name":"Nikhil Sai Gatla"}'),
          ('94000000-0000-4000-8000-000000000004', 'tech-test@example.org', '{"full_name":"Xander Martinez"}'),
          ('94000000-0000-4000-8000-000000000005', 'same-name@example.org', '{"full_name":"Xander Martinez"}'),
          ('94000000-0000-4000-8000-000000000006', 'pr-test@example.org', '{"full_name":"Aadhya Polkam"}');
        UPDATE leadership_entries SET assignee_id = '94000000-0000-4000-8000-000000000003'
          WHERE position = 'founding_president';
        UPDATE leadership_entries SET assignee_id = '94000000-0000-4000-8000-000000000004'
          WHERE position = 'technology_chair';
        UPDATE profiles SET
          avatar_url = 'https://test.supabase.co/storage/v1/object/public/leadership-photos/profiles/94000000-0000-4000-8000-000000000004/tech.png',
          bio = 'Maintains the member portal.'
          WHERE id = '94000000-0000-4000-8000-000000000004';
      `);
    }
    await db.exec(await readFile(`supabase/migrations/${name}`, "utf8"));
  } catch (e) {
    console.error(`Migration failed: ${name}\n${e.message} position ${e.position}`);
    const sql = await readFile(`supabase/migrations/${name}`, "utf8");
    console.error(sql.slice(Number(e.position) - 180, Number(e.position) + 180));
    process.exit(1);
  }
}
console.log("All migrations applied.");
const ids = Object.fromEntries(
  ["officer", "mentor", "otherMentor", "learner", "otherLearner", "pending"].map((k, i) => [
    k,
    `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  ]),
);
for (const [name, id] of Object.entries(ids)) {
  await db.query(`INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)`, [
    id,
    `${name}@example.org`,
    JSON.stringify({ full_name: name, cohort_preference: "Advanced" }),
  ]);
  if (name !== "pending")
    await db.query(
      `UPDATE applications SET status='approved',cohort_preference='Advanced' WHERE user_id=$1`,
      [id],
    );
}
await db.query(
  `INSERT INTO user_roles(user_id,role) VALUES($1,'officer'),($2,'mentor'),($3,'mentor')`,
  [ids.officer, ids.mentor, ids.otherMentor],
);
const course = (
  await db.query(
    `INSERT INTO courses(mentor_id,title) VALUES($1,'Research methods') RETURNING id`,
    [ids.mentor],
  )
).rows[0].id;
const otherCourse = (
  await db.query(`INSERT INTO courses(mentor_id,title) VALUES($1,'Other course') RETURNING id`, [
    ids.otherMentor,
  ])
).rows[0].id;
await db.query(`INSERT INTO course_enrollments(course_id,student_id) VALUES($1,$2),($3,$4)`, [
  course,
  ids.learner,
  otherCourse,
  ids.otherLearner,
]);
const assignment = (
  await db.query(
    `INSERT INTO assignments(course_id,title,due_date) VALUES($1,'Paper review',now()+interval '20 hours') RETURNING id`,
    [course],
  )
).rows[0].id;
await db.query(`INSERT INTO assignments(course_id,title,status) VALUES($1,'Draft','hidden')`, [
  course,
]);
async function as(user, fn) {
  await db.query(
    `SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)`,
    [ids[user] || user],
  );
  await db.exec("SET ROLE authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE");
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false)`,
    );
  }
}
let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}: ${e.message}`);
    throw e;
  }
}
async function denied(sql, params = []) {
  await assert.rejects(db.query(sql, params));
}
await check(
  "Learners and mentors see only assigned courses, officers retain oversight",
  async () => {
    for (const user of ["learner", "mentor", "otherLearner", "otherMentor"])
      assert.equal((await as(user, () => db.query("SELECT * FROM courses"))).rows.length, 1);
    assert.equal((await as("officer", () => db.query("SELECT * FROM courses"))).rows.length, 2);
    assert.equal((await as("learner", () => db.query("SELECT * FROM assignments"))).rows.length, 1);
    assert.equal(
      (await as("otherMentor", () => db.query("SELECT * FROM assignments"))).rows.length,
      0,
    );
  },
);
await check(
  "Pending applicants cannot approve themselves, edit verification, or access courses",
  async () => {
    await as("pending", async () => {
      await denied(`UPDATE applications SET status='approved' WHERE user_id=$1`, [ids.pending]);
      await denied(`UPDATE profiles SET verification_status='verified' WHERE id=$1`, [ids.pending]);
      assert.equal((await db.query("SELECT * FROM courses")).rows.length, 0);
    });
  },
);
await check("Private contact details are scoped; member directory returns no emails", async () => {
  const rows = (await as("mentor", () => db.query("SELECT id FROM profiles"))).rows;
  assert(rows.some((p) => p.id === ids.learner));
  assert(!rows.some((p) => p.id === ids.otherLearner));
  const dir = (await as("learner", () => db.query("SELECT * FROM portal_directory()"))).rows;
  assert(dir.length >= 5);
  assert(!("email" in dir[0]));
});
await check(
  "Rejected applicants can save a new draft and resubmit without approving themselves",
  async () => {
    for (const next of ["incomplete", "pending"]) {
      await db.query(
        "UPDATE applications SET status='rejected',decided_at=now(),decided_by=$1,notes='Prior decision' WHERE user_id=$2",
        [ids.officer, ids.pending],
      );
      await as("pending", async () => {
        await denied("UPDATE applications SET status='approved' WHERE user_id=$1", [ids.pending]);
        await denied("UPDATE applications SET notes='Forged decision' WHERE user_id=$1", [
          ids.pending,
        ]);
        const result = await db.query(
          "UPDATE applications SET status=$1,full_name='Reapplicant' WHERE user_id=$2 RETURNING status,decided_at,decided_by,notes",
          [next, ids.pending],
        );
        assert.equal(result.rows[0].status, next);
        assert.equal(result.rows[0].decided_at, null);
        assert.equal(result.rows[0].decided_by, null);
        assert.equal(result.rows[0].notes, null);
        if (next === "incomplete")
          await db.query(
            "UPDATE applications SET status='pending',submitted_at=now() WHERE user_id=$1",
            [ids.pending],
          );
        await denied("UPDATE applications SET status='approved' WHERE user_id=$1", [ids.pending]);
        assert.equal((await db.query("SELECT * FROM courses")).rows.length, 0);
      });
    }
    const history = await db.query(
      "SELECT metadata FROM admin_audit_log WHERE action='APPLICATION_REOPENED' AND target_user_id=$1",
      [ids.pending],
    );
    assert.equal(history.rows.length, 2);
    assert(history.rows.every((row) => row.metadata.previous_notes === "Prior decision"));
    await as("learner", () =>
      denied("UPDATE applications SET status='incomplete' WHERE user_id=$1", [ids.learner]),
    );
  },
);
await check("Only portal-selected avatars are kept for new and existing accounts", async () => {
  const existing = (
    await db.query(
      "SELECT id,avatar_url FROM profiles WHERE email IN ('legacy-google@example.org','legacy-upload@example.org') ORDER BY email",
    )
  ).rows;
  assert.equal(existing[0].avatar_url, null);
  assert(existing[1].avatar_url.endsWith("/photo.png"));
  const user = "90000000-0000-4000-8000-000000000003";
  await db.query(
    "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,'new-google@example.org',$2)",
    [
      user,
      JSON.stringify({
        avatar_url: "https://lh3.googleusercontent.com/new-google-photo",
        picture: "https://lh3.googleusercontent.com/another-photo",
      }),
    ],
  );
  assert.equal(
    (await db.query("SELECT avatar_url FROM profiles WHERE id=$1", [user])).rows[0].avatar_url,
    null,
  );
  const uploaded = `https://example.supabase.co/storage/v1/object/public/leadership-photos/profiles/${user}/chosen.png`;
  const entry = (
    await db.query(
      "INSERT INTO leadership_entries(position,title,division,assignee_id) VALUES('test_photo','Test photo','Test',$1) RETURNING id",
      [user],
    )
  ).rows[0].id;
  await as(user, async () => {
    await db.query("UPDATE profiles SET avatar_url=$1 WHERE id=$2", [uploaded, user]);
    assert.equal(
      (await db.query("SELECT avatar_url FROM profiles WHERE id=$1", [user])).rows[0].avatar_url,
      uploaded,
    );
    assert.equal(
      (await db.query("SELECT image_url FROM leadership_entries WHERE id=$1", [entry])).rows[0]
        .image_url,
      uploaded,
    );
    await db.query(
      "UPDATE profiles SET avatar_url='https://lh3.googleusercontent.com/not-selected' WHERE id=$1",
      [user],
    );
    assert.equal(
      (await db.query("SELECT avatar_url FROM profiles WHERE id=$1", [user])).rows[0].avatar_url,
      null,
    );
    assert.equal(
      (await db.query("SELECT image_url FROM leadership_entries WHERE id=$1", [entry])).rows[0]
        .image_url,
      null,
    );
  });
});
await check(
  "Password code sends are throttled atomically and available only to the server",
  async () => {
    await as("pending", () => denied("SELECT portal_claim_password_code($1)", [ids.pending]));
    await as("officer", () => denied("SELECT portal_claim_password_code($1)", [ids.pending]));
    await db.exec("SET ROLE service_role");
    try {
      assert.equal(
        (await db.query("SELECT portal_claim_password_code($1) allowed", [ids.pending])).rows[0]
          .allowed,
        true,
      );
      assert.equal(
        (await db.query("SELECT portal_claim_password_code($1) allowed", [ids.pending])).rows[0]
          .allowed,
        false,
      );
      await db.query(
        "UPDATE password_code_requests SET requested_at=now()-interval '61 seconds' WHERE user_id=$1",
        [ids.pending],
      );
      assert.equal(
        (await db.query("SELECT portal_claim_password_code($1) allowed", [ids.pending])).rows[0]
          .allowed,
        true,
      );
    } finally {
      await db.exec("RESET ROLE");
    }
  },
);
await check(
  "Course submissions accept work, prevent self-grading and identity changes",
  async () => {
    await as("learner", async () => {
      await db.query(
        `INSERT INTO submissions(assignment_id,student_id,content) VALUES($1,$2,'My work')`,
        [assignment, ids.learner],
      );
      await denied(`UPDATE submissions SET grade='A' WHERE assignment_id=$1`, [assignment]);
      await denied(`UPDATE submissions SET student_id=$1 WHERE assignment_id=$2`, [
        ids.otherLearner,
        assignment,
      ]);
    });
    await as("otherLearner", () =>
      denied(
        `INSERT INTO submissions(assignment_id,student_id,content) VALUES($1,$2,'Not enrolled')`,
        [assignment, ids.otherLearner],
      ),
    );
    await as("mentor", () =>
      db.query(`UPDATE submissions SET feedback='Well done',grade='95' WHERE assignment_id=$1`, [
        assignment,
      ]),
    );
    assert.equal(
      (
        await as("learner", () =>
          db.query(`SELECT grade FROM submissions WHERE assignment_id=$1`, [assignment]),
        )
      ).rows[0].grade,
      "95",
    );
  },
);
await check("Only officers can move enrollments and pair learners", async () => {
  await as("mentor", () =>
    denied("SELECT move_course_enrollment($1,$2,NULL)", [ids.learner, otherCourse]),
  );
  await as("officer", () =>
    db.query("SELECT move_course_enrollment($1,$2,$3)", [ids.learner, otherCourse, course]),
  );
  assert.equal(
    (await as("learner", () => db.query("SELECT id FROM courses"))).rows[0].id,
    otherCourse,
  );
  await as("officer", () =>
    db.query("SELECT move_course_enrollment($1,$2,$3)", [ids.learner, course, otherCourse]),
  );
});
await check("Help Desk questions and replies stay private", async () => {
  const ticket = (
    await as("learner", () =>
      db.query(
        `INSERT INTO help_tickets(requester_id,subject) VALUES($1,'A private question') RETURNING id`,
        [ids.learner],
      ),
    )
  ).rows[0].id;
  await as("learner", () =>
    db.query(`INSERT INTO help_replies(ticket_id,author_id,body) VALUES($1,$2,'Please help')`, [
      ticket,
      ids.learner,
    ]),
  );
  assert.equal(
    (await as("otherLearner", () => db.query("SELECT * FROM help_tickets"))).rows.length,
    0,
  );
  assert.equal((await as("mentor", () => db.query("SELECT * FROM help_replies"))).rows.length, 0);
  await as("otherLearner", () =>
    denied(`INSERT INTO help_replies(ticket_id,author_id,body) VALUES($1,$2,'Unauthorized')`, [
      ticket,
      ids.otherLearner,
    ]),
  );
  await as("officer", () =>
    db.query(
      `INSERT INTO help_replies(ticket_id,author_id,body) VALUES($1,$2,'Officer response')`,
      [ticket, ids.officer],
    ),
  );
  assert.equal((await as("learner", () => db.query("SELECT * FROM help_replies"))).rows.length, 2);
});
await check("Course discussion replies require enrollment", async () => {
  const post = (
    await as("mentor", () =>
      db.query(
        `INSERT INTO course_posts(course_id,author_id,title,body) VALUES($1,$2,'Discussion','Welcome') RETURNING id`,
        [course, ids.mentor],
      ),
    )
  ).rows[0].id;
  await as("learner", () =>
    db.query(`INSERT INTO course_replies(post_id,author_id,body) VALUES($1,$2,'My reply')`, [
      post,
      ids.learner,
    ]),
  );
  await as("otherLearner", () =>
    denied(`INSERT INTO course_replies(post_id,author_id,body) VALUES($1,$2,'Unauthorized')`, [
      post,
      ids.otherLearner,
    ]),
  );
});
await check(
  "Admissions audiences publish atomically and notify only selected learners",
  async () => {
    const payload = {
      title: "Private admissions task",
      instructions: "For selected applicants",
      targets_only: true,
      status: "published",
      submission_types: ["text"],
    };
    const result = await as("officer", () =>
      db.query("SELECT save_admissions_assignment(NULL,$1,$2) id", [
        JSON.stringify(payload),
        [ids.pending],
      ]),
    );
    const id = result.rows[0].id;
    assert.equal(
      (
        await as("pending", () =>
          db.query("SELECT * FROM admissions_assignments WHERE id=$1", [id]),
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await as("learner", () =>
          db.query("SELECT * FROM admissions_assignments WHERE id=$1", [id]),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (await as("mentor", () => db.query("SELECT * FROM admissions_assignments WHERE id=$1", [id])))
        .rows.length,
      0,
    );
    const notified = (
      await db.query(
        `SELECT user_id FROM notifications WHERE category='assignments' AND body='Private admissions task'`,
      )
    ).rows;
    assert.deepEqual(
      notified.map((n) => n.user_id),
      [ids.pending],
    );
  },
);
let event;
await check(
  "Event capacity, duplicate registrations, cancellation, and registration deadlines",
  async () => {
    event = (
      await as("officer", () =>
        db.query(
          `INSERT INTO portal_events(title,starts_at,ends_at,capacity,created_by) VALUES('Workshop',now()+interval '20 hours',now()+interval '21 hours',1,$1) RETURNING id`,
          [ids.officer],
        ),
      )
    ).rows[0].id;
    await as("learner", () => db.query("SELECT register_portal_event($1)", [event]));
    await as("learner", () => db.query("SELECT register_portal_event($1)", [event]));
    assert.equal((await db.query("SELECT * FROM event_registrations")).rows.length, 1);
    await as("otherLearner", () => denied("SELECT register_portal_event($1)", [event]));
    await as("learner", () => db.query("SELECT register_portal_event($1,true)", [event]));
    await as("otherLearner", () => db.query("SELECT register_portal_event($1)", [event]));
    await as("officer", () =>
      db.query(`UPDATE portal_events SET cancelled=true WHERE id=$1`, [event]),
    );
    await as("learner", () => denied("SELECT register_portal_event($1)", [event]));
    await as("officer", () =>
      db.query(
        `UPDATE portal_events SET cancelled=false,registration_deadline=now()-interval '1 minute' WHERE id=$1`,
        [event],
      ),
    );
    await as("otherLearner", () => db.query("SELECT register_portal_event($1,true)", [event]));
    await as("learner", () => denied("SELECT register_portal_event($1)", [event]));
  },
);
let slot;
await check("Reviewer availability cannot overlap; private meeting links are hidden", async () => {
  slot = (
    await as("mentor", () =>
      db.query(
        `INSERT INTO interview_slots(mentor_id,leader_id,starts_at,ends_at,meeting_link) VALUES($1,$2,now()+interval '22 hours',now()+interval '23 hours','https://example.org/private-interview') RETURNING id`,
        [ids.mentor, ids.officer],
      ),
    )
  ).rows[0].id;
  await as("otherMentor", () =>
    denied(
      `INSERT INTO interview_slots(mentor_id,leader_id,starts_at,ends_at,meeting_link) VALUES($1,$2,now()+interval '22 hours 30 minutes',now()+interval '23 hours 30 minutes','https://example.org/overlap')`,
      [ids.otherMentor, ids.officer],
    ),
  );
  assert.equal(
    (await as("learner", () => db.query("SELECT * FROM interview_slots"))).rows.length,
    0,
  );
  assert.equal(
    (await as("learner", () => db.query("SELECT * FROM available_interview_slots()"))).rows.length,
    1,
  );
});
await check(
  "Portfolio stages, interview booking uniqueness, privacy, and decision placement",
  async () => {
    for (const name of ["learner", "otherLearner"]) {
      await as(name, () =>
        denied(
          `SELECT save_cohort_portfolio('Topic','Experience','Skills','Previous work',$1,true)`,
          [`${ids[name]}/not-uploaded.pdf`],
        ),
      );
      await db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES('cohort-portfolios',$1)`, [
        `${ids[name]}/paper.pdf`,
      ]);
      await as(name, () =>
        db.query(
          `SELECT save_cohort_portfolio('Topic','Experience','Skills','Previous work',$1,true)`,
          [`${ids[name]}/paper.pdf`],
        ),
      );
      const application = (
        await db.query("SELECT id FROM cohort_applications WHERE user_id=$1", [ids[name]])
      ).rows[0].id;
      await as("officer", () =>
        db.query(`SELECT review_cohort_application($1,'Interview Scheduling')`, [application]),
      );
    }
    await as("learner", () => db.query("SELECT book_cohort_interview($1)", [slot]));
    await as("otherLearner", () => denied("SELECT book_cohort_interview($1)", [slot]));
    assert.equal(
      (await as("learner", () => db.query("SELECT * FROM interview_slots"))).rows.length,
      1,
    );
    assert.equal(
      (await as("otherLearner", () => db.query("SELECT * FROM interview_bookings"))).rows.length,
      0,
    );
    assert.equal(
      (
        await as("otherMentor", () =>
          db.query("SELECT * FROM cohort_applications WHERE user_id=$1", [ids.learner]),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await as("mentor", () =>
          db.query("SELECT * FROM cohort_applications WHERE user_id=$1", [ids.learner]),
        )
      ).rows.length,
      1,
    );
    await as("mentor", () =>
      denied(`UPDATE interview_slots SET starts_at=starts_at+interval '1 hour' WHERE id=$1`, [
        slot,
      ]),
    );
    const application = (
      await db.query("SELECT id FROM cohort_applications WHERE user_id=$1", [ids.learner])
    ).rows[0].id;
    await as("officer", () =>
      db.query(`SELECT review_cohort_application($1,'Decision Released','Accepted',$2)`, [
        application,
        course,
      ]),
    );
    assert.equal(
      (
        await as("learner", () =>
          db.query("SELECT status,decision FROM cohort_applications WHERE id=$1", [application]),
        )
      ).rows[0].status,
      "Decision Released",
    );
  },
);
await check(
  "Activity notifications create both delivery channels; SMS requires explicit consent",
  async () => {
    const notes = (await db.query(`SELECT * FROM notifications WHERE user_id=$1`, [ids.learner]))
      .rows;
    assert(notes.some((n) => n.title === "Membership approved"));
    assert(notes.some((n) => n.title === "Assignment feedback available"));
    assert(notes.some((n) => n.title === "Beyond Medicine Help Desk"));
    const count = (
      await db.query(
        `SELECT count(*)::int n FROM notification_deliveries WHERE notification_id IN (SELECT id FROM notifications WHERE user_id=$1)`,
        [ids.learner],
      )
    ).rows[0].n;
    assert.equal(count, notes.length * 2);
    await as("learner", async () => {
      await denied(`UPDATE notification_preferences SET sms_enabled=true WHERE user_id=$1`, [
        ids.learner,
      ]);
      await db.query(
        `UPDATE notification_preferences SET sms_enabled=true,phone='+12025550123' WHERE user_id=$1`,
        [ids.learner],
      );
      assert(
        (await db.query("SELECT sms_consent_at FROM notification_preferences")).rows[0]
          .sms_consent_at,
      );
      await denied("SELECT queue_portal_reminders()");
      await denied("SELECT * FROM claim_notification_deliveries(40)");
    });
  },
);
await check("Reminder runs deduplicate; workers lease each job only once", async () => {
  await db.query("SELECT queue_portal_reminders()");
  const count = (await db.query("SELECT count(*)::int n FROM notifications")).rows[0].n;
  await db.query("SELECT queue_portal_reminders()");
  assert.equal((await db.query("SELECT count(*)::int n FROM notifications")).rows[0].n, count);
  const first = (await db.query("SELECT * FROM claim_notification_deliveries(10)")).rows;
  const second = (await db.query("SELECT * FROM claim_notification_deliveries(10)")).rows;
  assert(first.length > 0);
  assert(second.every((j) => !first.some((f) => f.id === j.id)));
});
await check("Private attachments enforce course, assignment, and learner ownership", async () => {
  const resource = `${course}/${assignment}/guide.pdf`,
    submitted = `${ids.learner}/${assignment}/work.pdf`;
  await as("mentor", () =>
    db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES('course-resources',$1)`, [
      resource,
    ]),
  );
  await as("learner", () =>
    db.query(`INSERT INTO storage.objects(bucket_id,name) VALUES('course-submissions',$1)`, [
      submitted,
    ]),
  );
  assert.equal(
    (
      await as("learner", () =>
        db.query(`SELECT name FROM storage.objects WHERE name=$1`, [resource]),
      )
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await as("otherLearner", () =>
        db.query(`SELECT name FROM storage.objects WHERE name IN ($1,$2)`, [resource, submitted]),
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await as("mentor", () =>
        db.query(`SELECT name FROM storage.objects WHERE name=$1`, [submitted]),
      )
    ).rows.length,
    1,
  );
  await as("otherMentor", () =>
    denied(`INSERT INTO storage.objects(bucket_id,name) VALUES('course-resources',$1)`, [
      `${course}/${assignment}/wrong.pdf`,
    ]),
  );
});
await check("Custom meetings cannot be accessed by self-invitation", async () => {
  const meeting = (
    await as("officer", () =>
      db.query(
        `INSERT INTO meetings(title,starts_at,visibility,created_by) VALUES('Private appointment',now()+interval '20 hours','custom',$1) RETURNING id`,
        [ids.officer],
      ),
    )
  ).rows[0].id;
  await as("officer", () =>
    db.query(`INSERT INTO meeting_attendees(meeting_id,user_id) VALUES($1,$2)`, [
      meeting,
      ids.learner,
    ]),
  );
  assert.equal(
    (await as("learner", () => db.query(`SELECT id FROM meetings WHERE id=$1`, [meeting]))).rows
      .length,
    1,
  );
  assert.equal(
    (await as("otherLearner", () => db.query(`SELECT id FROM meetings WHERE id=$1`, [meeting])))
      .rows.length,
    0,
  );
  await as("otherLearner", () =>
    denied(`INSERT INTO meeting_attendees(meeting_id,user_id) VALUES($1,$2)`, [
      meeting,
      ids.otherLearner,
    ]),
  );
});
await check(
  "Notification content is immutable to members; confirmed auth emails sync safely",
  async () => {
    await as("learner", () =>
      denied(`UPDATE notifications SET body='Forged' WHERE user_id=$1`, [ids.learner]),
    );
    await as("learner", () =>
      denied(`UPDATE profiles SET email='unverified@example.org' WHERE id=$1`, [ids.learner]),
    );
    await db.query(`UPDATE auth.users SET email='confirmed@example.org' WHERE id=$1`, [
      ids.learner,
    ]);
    assert.equal(
      (await db.query(`SELECT email FROM profiles WHERE id=$1`, [ids.learner])).rows[0].email,
      "confirmed@example.org",
    );
  },
);
await check(
  "Unread counts, read receipts, and suspension are enforced in the database",
  async () => {
    const conv = (
      await as("learner", () =>
        db.query("SELECT start_direct_conversation($1) id", [ids.otherLearner]),
      )
    ).rows[0].id;
    await as("learner", () =>
      db.query(`INSERT INTO messages(conversation_id,sender_id,body) VALUES($1,$2,'Hello')`, [
        conv,
        ids.learner,
      ]),
    );
    assert.equal(
      (await as("otherLearner", () => db.query("SELECT portal_unread_message_count() n"))).rows[0]
        .n,
      1,
    );
    await as("otherLearner", () => db.query("SELECT mark_conversation_read($1)", [conv]));
    assert.equal(
      (await as("otherLearner", () => db.query("SELECT portal_unread_message_count() n"))).rows[0]
        .n,
      0,
    );
    await db.query(`UPDATE profiles SET status='suspended' WHERE id=$1`, [ids.learner]);
    await as("learner", async () => {
      assert.equal((await db.query("SELECT * FROM courses")).rows.length, 0);
      assert.equal((await db.query("SELECT * FROM messages")).rows.length, 0);
      assert.equal((await db.query("SELECT * FROM help_tickets")).rows.length, 0);
      assert.equal((await db.query("SELECT * FROM cohort_applications")).rows.length, 0);
      await denied(
        `INSERT INTO messages(conversation_id,sender_id,body) VALUES($1,$2,'Should fail')`,
        [conv, ids.learner],
      );
      await denied(`UPDATE profiles SET status='active' WHERE id=$1`, [ids.learner]);
    });
  },
);
await check(
  "Every re-application cycle notifies once without duplicating unchanged pending updates",
  async () => {
    const user = "90000000-0000-4000-8000-000000000011";
    await db.query("INSERT INTO auth.users(id,email) VALUES($1,'notification-cycle@example.org')", [
      user,
    ]);
    for (const submitted of ["2026-12-28T10:00:00Z", "2026-12-29T10:00:00Z"]) {
      await as(user, () =>
        db.query("UPDATE applications SET status='pending',submitted_at=$2 WHERE user_id=$1", [
          user,
          submitted,
        ]),
      );
      await as(user, () =>
        db.query("UPDATE applications SET full_name='Updated name' WHERE user_id=$1", [user]),
      );
      await db.query(
        "UPDATE applications SET status='rejected',decided_at=now() WHERE user_id=$1",
        [user],
      );
    }
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int n FROM notifications WHERE user_id=$1 AND title='Application received'",
          [user],
        )
      ).rows[0].n,
      2,
    );
  },
);
await check("Personal appointments remain owner-only and reminders deduplicate", async () => {
  const appointment = (
    await as("otherLearner", () =>
      db.query(
        "INSERT INTO personal_appointments(user_id,title,starts_at,ends_at,reminder_hours) VALUES($1,'Private appointment',now()+interval '5 hours',now()+interval '6 hours',6) RETURNING id",
        [ids.otherLearner],
      ),
    )
  ).rows[0].id;
  for (const user of ["officer", "mentor", "pending"]) {
    assert.equal(
      (
        await as(user, () =>
          db.query("SELECT id FROM personal_appointments WHERE id=$1", [appointment]),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await as(user, () =>
          db.query(
            "UPDATE personal_appointments SET title='Not allowed' WHERE id=$1 RETURNING id",
            [appointment],
          ),
        )
      ).rows.length,
      0,
    );
  }
  await as("otherLearner", () =>
    denied("UPDATE personal_appointments SET user_id=$1 WHERE id=$2", [ids.mentor, appointment]),
  );
  await as("otherLearner", () =>
    denied(
      "INSERT INTO personal_appointments(user_id,title,starts_at,ends_at) VALUES($1,'Bad dates',now(),now()-interval '1 hour')",
      [ids.otherLearner],
    ),
  );
  await db.query("SELECT queue_portal_reminders()");
  await db.query("SELECT queue_portal_reminders()");
  assert.equal(
    (
      await db.query(
        "SELECT count(*)::int n FROM notifications WHERE user_id=$1 AND dedupe_key LIKE $2",
        [ids.otherLearner, `%${appointment}%`],
      )
    ).rows[0].n,
    2,
  );
  await as("otherLearner", () =>
    db.query("DELETE FROM personal_appointments WHERE id=$1", [appointment]),
  );
});
await check(
  "Cohort evaluations are private to reviewers and officers, with officer-only final decisions",
  async () => {
    const application = (
      await db.query("SELECT id FROM cohort_applications WHERE user_id=$1", [ids.otherLearner])
    ).rows[0].id;
    const nextSlot = (
      await as("officer", () =>
        db.query(
          "INSERT INTO interview_slots(mentor_id,leader_id,starts_at,ends_at,meeting_link) VALUES($1,$2,now()+interval '10 days',now()+interval '10 days 1 hour','https://example.org/interview') RETURNING id",
          [ids.mentor, ids.officer],
        ),
      )
    ).rows[0].id;
    await as("otherLearner", () => db.query("SELECT book_cohort_interview($1)", [nextSlot]));
    const evaluation = (
      await as("mentor", () =>
        db.query(
          "INSERT INTO cohort_evaluations(application_id,reviewer_id,research_score,readiness_score,recommendation,notes) VALUES($1,$2,4,4,'ready','Private reviewer notes') RETURNING id",
          [application, ids.mentor],
        ),
      )
    ).rows[0].id;
    for (const name of ["otherLearner", "otherMentor", "pending"])
      assert.equal(
        (
          await as(name, () =>
            db.query("SELECT id FROM cohort_evaluations WHERE application_id=$1", [application]),
          )
        ).rows.length,
        0,
      );
    await as("otherMentor", () =>
      denied(
        "INSERT INTO cohort_evaluations(application_id,reviewer_id,research_score,readiness_score,recommendation,notes) VALUES($1,$2,4,4,'ready','Not assigned')",
        [application, ids.otherMentor],
      ),
    );
    assert.equal(
      (
        await as("officer", () =>
          db.query("SELECT id FROM cohort_evaluations WHERE application_id=$1", [application]),
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await as("officer", () =>
          db.query("UPDATE cohort_evaluations SET notes='Overwrite' WHERE id=$1 RETURNING id", [
            evaluation,
          ]),
        )
      ).rows.length,
      0,
    );
    await as("mentor", () =>
      db.query("UPDATE cohort_evaluations SET notes='Updated private notes' WHERE id=$1", [
        evaluation,
      ]),
    );
    await as("mentor", () =>
      denied("UPDATE cohort_evaluations SET reviewer_id=$1 WHERE id=$2", [ids.officer, evaluation]),
    );
    await as("mentor", () =>
      denied("SELECT review_cohort_application($1,'Decision Released','Accepted',NULL)", [
        application,
      ]),
    );
    await as("officer", () =>
      db.query("SELECT review_cohort_application($1,'Decision Released','Accepted',NULL)", [
        application,
      ]),
    );
    assert.equal(
      (
        await as("mentor", () =>
          db.query("UPDATE cohort_evaluations SET notes='Late change' WHERE id=$1 RETURNING id", [
            evaluation,
          ]),
        )
      ).rows.length,
      0,
    );
    assert.equal(
      (
        await as("otherLearner", () =>
          db.query("SELECT id FROM cohort_evaluations WHERE application_id=$1", [application]),
        )
      ).rows.length,
      0,
    );
  },
);
await check(
  "Anonymous recovery rates are service-only and limit email/IP requests without storing email addresses",
  async () => {
    const emailKey = "b".repeat(64),
      ipKey = "a".repeat(64);
    await as("officer", () =>
      denied("SELECT portal_claim_password_recovery('otherLearner@example.org',$1,$2)", [
        emailKey,
        ipKey,
      ]),
    );
    await db.exec("SET ROLE anon");
    try {
      await denied("SELECT portal_claim_password_recovery('otherLearner@example.org',$1,$2)", [
        emailKey,
        ipKey,
      ]);
    } finally {
      await db.exec("RESET ROLE");
    }
    await db.exec("SET ROLE service_role");
    try {
      for (let index = 0; index < 5; index++) {
        assert.equal(
          (
            await db.query(
              "SELECT portal_claim_password_recovery('otherLearner@example.org',$1,$2) recipient",
              [emailKey, ipKey],
            )
          ).rows[0].recipient,
          ids.otherLearner,
        );
        assert.equal(
          (
            await db.query(
              "SELECT portal_claim_password_recovery('otherLearner@example.org',$1,$2) recipient",
              [emailKey, ipKey],
            )
          ).rows[0].recipient,
          null,
        );
        await db.query(
          "UPDATE password_recovery_limits SET last_requested_at=now()-interval '61 seconds' WHERE key=$1",
          ["email:" + emailKey],
        );
      }
      assert.equal(
        (
          await db.query(
            "SELECT portal_claim_password_recovery('otherLearner@example.org',$1,$2) recipient",
            [emailKey, ipKey],
          )
        ).rows[0].recipient,
        null,
      );
      const anotherIp = "c".repeat(64);
      for (let index = 0; index < 31; index++)
        await db.query("SELECT portal_claim_password_recovery('unknown@example.org',$1,$2)", [
          index.toString(16).padStart(64, "0"),
          anotherIp,
        ]);
      assert.equal(
        (
          await db.query("SELECT attempts FROM password_recovery_limits WHERE key=$1", [
            "ip:" + anotherIp,
          ])
        ).rows[0].attempts,
        30,
      );
      assert.equal(
        (
          await db.query("SELECT count(*)::int n FROM password_recovery_limits WHERE key=$1", [
            "email:" + (30).toString(16).padStart(64, "0"),
          ])
        ).rows[0].n,
        0,
      );
    } finally {
      await db.exec("RESET ROLE");
    }
  },
);
await check("Org chart enforces division boundaries and reporting levels", async () => {
  const [president, administration, pr, mentorship] = await Promise.all(
    ["founding_president", "vc_administration", "vc_public_relations", "vc_mentorship"].map(
      async (position) => {
        const {
          rows: [{ id }],
        } = await db.query(`INSERT INTO auth.users(email) VALUES($1) RETURNING id`, [
          `chart-${position}@example.org`,
        ]);
        await db.query("UPDATE applications SET status='approved' WHERE user_id=$1", [id]);
        await db.query("INSERT INTO user_positions(user_id,position) VALUES($1,$2)", [
          id,
          position,
        ]);
        return id;
      },
    ),
  );
  const roster = await as(president, () =>
    db.query(`SELECT * FROM org_chart_entries ORDER BY sort_order`),
  );
  assert.equal(roster.rows.length, 12);
  assert.deepEqual(
    roster.rows.filter((r) => r.kind === "division").map((r) => r.member_name),
    ["Aadya Tekula", "Aadhya Polkam", "Sohni Pathan"],
  );
  assert.equal(roster.rows.find((r) => r.id === "treasury-chair").parent_id, "administration");
  assert.equal(roster.rows.find((r) => r.id === "outreach-chair").member_name, null);
  assert.equal(
    roster.rows.find((r) => r.id === "technology-chair").member_id,
    "94000000-0000-4000-8000-000000000004",
  );
  assert.equal(roster.rows.find((r) => r.id === "public-relations").member_id, null);
  await db.exec("SET ROLE anon");
  try {
    const publicRoster = (await db.query("SELECT * FROM public_org_chart_leadership()")).rows;
    const founder = publicRoster.find((entry) => entry.id === "founding-president");
    const technologyChair = publicRoster.find((entry) => entry.id === "technology-chair");
    assert.equal(founder.member_name, "Nikhil Sai Gatla");
    assert.equal(technologyChair.member_bio, "Maintains the member portal.");
    assert(technologyChair.avatar_url.endsWith("/tech.png"));
  } finally {
    await db.exec("RESET ROLE");
  }
  assert.equal(
    (await as("learner", () => db.query("SELECT id FROM org_chart_entries"))).rows.length,
    0,
  );
  await db.query("INSERT INTO user_roles(user_id,role) VALUES($1,'executive')", [ids.officer]);
  await as("officer", async () => {
    assert.equal((await db.query("SELECT id FROM org_chart_entries")).rows.length, 12);
    assert.equal(
      (await db.query("UPDATE org_chart_entries SET title=title RETURNING id")).rows.length,
      0,
    );
  });

  await as(administration, async () => {
    const change = (id) =>
      db.query("UPDATE org_chart_entries SET title=title WHERE id=$1 RETURNING id", [id]);
    assert.equal((await change("treasury-chair")).rows.length, 1);
    assert.equal((await change("administration")).rows.length, 0);
    assert.equal((await change("outreach-chair")).rows.length, 0);
    assert.equal(
      (await db.query("DELETE FROM org_chart_entries WHERE id='outreach-chair' RETURNING id")).rows
        .length,
      0,
    );
    await denied(
      `UPDATE org_chart_entries SET division_id='public-relations',parent_id='public-relations' WHERE id='treasury-chair'`,
    );
    await denied(
      `UPDATE org_chart_entries SET parent_id='public-relations' WHERE id='treasury-chair'`,
    );
    await denied(`INSERT INTO org_chart_entries(kind, division_id, parent_id, title)
      VALUES ('chair', 'public-relations', 'public-relations', 'New chair')`);
  });
  await as(pr, async () => {
    assert.equal(
      (
        await db.query(
          "UPDATE org_chart_entries SET member_name='New appointee' WHERE id='outreach-chair' RETURNING id",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query(
          "UPDATE org_chart_entries SET title=title WHERE id='treasury-chair' RETURNING id",
        )
      ).rows.length,
      0,
    );
  });
  await as(mentorship, async () => {
    await db.query(`INSERT INTO org_chart_entries(id, kind, division_id, parent_id, title, member_name)
      VALUES ('mentor-test', 'mentor', 'mentorship', 'mentorship', 'Mentor', 'Test Mentor')`);
    const cohorts = await db.query(
      "SELECT id, title FROM org_chart_entries WHERE parent_id='mentor-test' ORDER BY sort_order",
    );
    assert.deepEqual(
      cohorts.rows.map((row) => row.title),
      ["Beginner", "Intermediate", "Advanced"],
    );
    await denied(`INSERT INTO org_chart_entries(kind, division_id, parent_id, title, member_name)
      VALUES ('student', 'mentorship', 'mentor-test', 'Student', 'Test Student')`);
    await db.query(
      `INSERT INTO org_chart_entries(id, kind, division_id, parent_id, title, member_name)
      VALUES ('student-test', 'student', 'mentorship', $1, 'Student', 'Test Student')`,
      [cohorts.rows[0].id],
    );
    await db.query(`UPDATE org_chart_entries SET parent_id=$1 WHERE id='student-test'`, [
      cohorts.rows[1].id,
    ]);
    await denied("DELETE FROM org_chart_entries WHERE id='mentor-test'");
    assert.equal(
      (await db.query("DELETE FROM org_chart_entries WHERE id='student-test' RETURNING id")).rows
        .length,
      1,
    );
  });
  await as(president, async () => {
    assert.equal(
      (
        await db.query(
          "UPDATE org_chart_entries SET member_name='President' WHERE id='founding-president' RETURNING id",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query(
          "UPDATE org_chart_entries SET division_id='public-relations',parent_id='public-relations' WHERE id='treasury-chair' RETURNING id",
        )
      ).rows.length,
      1,
    );
  });
});

await check("Org chart member search, assignments, and publishing share scoped data", async () => {
  const leadership = await db.query("SELECT user_id, position FROM user_positions");
  const actor = (position) => leadership.rows.find((entry) => entry.position === position).user_id;
  const founder = actor("founding_president");
  const mentorLead = actor("vc_mentorship");
  const administration = actor("vc_administration");
  const [{ id: beginner }, { id: intermediate }] = (
    await db.query(
      "SELECT id FROM org_chart_entries WHERE parent_id='mentor-test' ORDER BY sort_order",
    )
  ).rows;
  const avatar = `https://test.supabase.co/storage/v1/object/public/leadership-photos/profiles/${ids.learner}/portrait.png`;
  await db.query("UPDATE profiles SET status='active', avatar_url=$1 WHERE id=$2", [
    avatar,
    ids.learner,
  ]);
  await as("learner", async () => {
    assert.equal(
      (await db.query("SELECT * FROM search_org_chart_members('student', 'mentorship', '')")).rows
        .length,
      0,
    );
    await denied("SELECT assign_org_chart_students($1, $2)", [beginner, [ids.learner]]);
    assert.equal((await db.query("SELECT * FROM portal_org_chart()")).rows.length, 0);
  });
  await as(administration, async () => {
    assert.equal(
      (await db.query("SELECT * FROM search_org_chart_members('student', 'mentorship', '')")).rows
        .length,
      0,
    );
    await denied("SELECT assign_org_chart_students($1, $2)", [beginner, [ids.learner]]);
    await denied(
      "SELECT move_org_chart_branch('mentor-test', 'administration', 'Mentor', NULL, NULL, NULL, 10)",
    );
  });
  await as(mentorLead, async () => {
    const matches = (
      await db.query("SELECT * FROM search_org_chart_members('student', 'mentorship', 'learner')")
    ).rows;
    assert(matches.some((member) => member.id === ids.learner && member.avatar_url === avatar));
    assert(matches.every((member) => member.matched_email === null));
    const emails = (
      await db.query(
        "SELECT * FROM search_org_chart_members('student', 'mentorship', '', ARRAY['confirmed@example.org', 'other', 'pending@example.org'])",
      )
    ).rows;
    assert.deepEqual(
      emails.map((member) => member.matched_email),
      ["confirmed@example.org"],
    );
    const assign = async (cohort, members) =>
      (await db.query("SELECT assign_org_chart_students($1, $2) AS assigned", [cohort, members]))
        .rows[0].assigned;
    await assert.rejects(assign(beginner, [ids.learner, ids.pending]));
    assert.equal(await assign(beginner, [ids.learner, ids.otherLearner, ids.learner]), 2);
    assert.equal(await assign(beginner, [ids.learner, ids.otherLearner]), 0);
    assert.equal(await assign(intermediate, [ids.learner]), 1);
    assert.equal(await assign(beginner, [ids.otherLearner]), 0);
    await denied(
      "INSERT INTO org_chart_entries(kind, division_id, parent_id, title, member_id) VALUES ('student', 'mentorship', $1, 'Duplicate', $2)",
      [beginner, ids.learner],
    );
    const student = (
      await db.query("SELECT * FROM portal_org_chart() WHERE kind='student' AND member_id=$1", [
        ids.learner,
      ])
    ).rows[0];
    assert.equal(student.parent_id, intermediate);
    assert.equal(student.avatar_url, avatar);
    await db.query(
      "UPDATE org_chart_entries SET member_name=NULL, member_id=NULL WHERE id='mentor-test'",
    );
  });

  await as(founder, async () => {
    await db.query(
      "SELECT move_org_chart_branch('mentor-test', 'administration', 'Research Mentor', 'Mentor description', $1, 'Former display name', 100)",
      [ids.learner],
    );
    const branch = (
      await db.query(
        "SELECT * FROM portal_org_chart() WHERE id IN ('mentor-test', $1, $2) OR kind='student'",
        [beginner, intermediate],
      )
    ).rows;
    assert.equal(branch.length, 5);
    assert(branch.every((entry) => entry.division_id === "administration"));
  });
  await as(mentorLead, async () => {
    await db.query(
      "INSERT INTO org_chart_entries (id, kind, division_id, parent_id, title) VALUES ('mentor-second', 'mentor', 'mentorship', 'mentorship', 'Second mentor')",
    );
    const target = (
      await db.query("SELECT id FROM org_chart_entries WHERE parent_id='mentor-second' LIMIT 1")
    ).rows[0].id;
    await denied("SELECT assign_org_chart_students($1, $2)", [target, [ids.learner]]);
  });

  const memberBio = "I help students get started with research.";
  await as("learner", async () => {
    await db.query("UPDATE profiles SET bio=$1 WHERE id=$2", [memberBio, ids.learner]);
  });
  await db.exec("SET ROLE anon");
  try {
    await denied("SELECT * FROM org_chart_entries");
    await denied("SELECT * FROM portal_org_chart()");
    await denied("SELECT * FROM search_org_chart_members('student', 'mentorship')");
    const published = (await db.query("SELECT * FROM public_org_chart_leadership()")).rows;
    assert(published.every((entry) => !["cohort", "student"].includes(entry.kind)));
    assert(
      published.every(
        (entry) => !("member_id" in entry) && !("email" in entry) && !("phone" in entry),
      ),
    );
    const mentor = published.find((entry) => entry.id === "mentor-test");
    assert.equal(mentor.description, "Mentor description");
    assert.equal(mentor.title, "Research Mentor");
    assert.equal(mentor.avatar_url, avatar);
    assert.equal(mentor.member_name, "learner");
    assert.equal(mentor.member_bio, memberBio);
  } finally {
    await db.exec("RESET ROLE");
  }
  await as(administration, async () => {
    await db.query(
      "UPDATE org_chart_entries SET member_id=NULL, member_name=NULL WHERE id='mentor-test'",
    );
    const vacant = (
      await db.query("SELECT * FROM public_org_chart_leadership() WHERE id='mentor-test'")
    ).rows[0];
    assert.equal(vacant.member_name, null);
    assert.equal(vacant.avatar_url, null);
    assert.equal(vacant.member_bio, null);
    assert.equal(
      (await db.query("DELETE FROM org_chart_entries WHERE id='treasury-chair' RETURNING id")).rows
        .length,
      0,
    );
    await db.query(
      "INSERT INTO org_chart_entries (id, kind, title, division_id, parent_id, member_id) VALUES ('chair-remove', 'chair', 'Temp role', 'administration', 'administration', $1)",
      [ids.learner],
    );
    assert.equal(
      (await db.query("SELECT * FROM public_org_chart_leadership() WHERE id='chair-remove'")).rows
        .length,
      1,
    );
    await db.query("DELETE FROM org_chart_entries WHERE id='chair-remove'");
    assert.equal(
      (await db.query("SELECT * FROM public_org_chart_leadership() WHERE id='chair-remove'")).rows
        .length,
      0,
    );
  });
});

console.log(`${passed} database integration checks passed.`);
await db.close();
