import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const student = JSON.parse(await readFile("src/lib/portal/mentorship/curriculum.json", "utf8"));
const teaching = JSON.parse(
  await readFile("src/lib/portal/mentorship/teaching.server.json", "utf8"),
);
async function importTs(file, replace) {
  const { outputText } = ts.transpileModule(replace(await readFile(file, "utf8")), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
globalThis.mentorshipStudentFixture = student;
const materials = await importTs("src/lib/portal/mentorship/materials.ts", (s) =>
  s.replace(/import source from [^;]+;/, "const source = globalThis.mentorshipStudentFixture;"),
);

test("the supplied curriculum retains all sessions, slides, documents, and cross-references", () => {
  assert.equal(student.meetings.length, 5);
  assert.equal(
    student.meetings.reduce((n, m) => n + m.slides.length, 0),
    89,
  );
  assert.equal(student.templates.length, 12);
  assert.equal(student.rubrics.length, 5);
  assert.equal(Object.keys(student.activities).length, 16);
  for (const meeting of student.meetings) {
    assert.ok(student.templates.some((t) => t.id === meeting.assignment.template));
    for (const id of meeting.activities) assert.ok(student.activities[id]);
    assert.equal(teaching.meetings[meeting.id].notes.length, meeting.slides.length);
    assert.ok(teaching.meetings[meeting.id].plan.length);
    assert.equal(meeting.plan, undefined);
    assert.equal(meeting.prep, undefined);
    for (const slide of meeting.slides) {
      assert.equal(slide.n, undefined);
      if (slide.t === "quiz")
        assert.ok(slide.a === -1 || (slide.a >= 0 && slide.a < slide.o.length));
    }
  }
  assert.equal(student.guides.mentor, undefined);
  assert.equal(student.comments, undefined);
});

test("reviewed curriculum HTML cannot run scripts, load embedded apps, or leak group invitation links", () => {
  const data = JSON.stringify({ student, teaching });
  assert.doesNotMatch(
    data,
    /<(?:script|iframe|object|embed|form)\b|\bon\w+\s*=|javascript:|data:image|chat\.whatsapp\.com|window\.claude/i,
  );
  for (const milestone of student.milestones) {
    assert.equal(milestone[3].length, student.cohorts.length);
    for (const date of milestone[3]) assert.ok(Number.isFinite(Date.parse(date)));
  }
});

test("rubric reports require every criterion and match the chosen scoring descriptor", () => {
  const rubric = student.rubrics[0];
  assert.throws(() => materials.rubricReport(rubric, [], []), /every criterion/);
  for (const bad of [0, 5, 2.5, NaN])
    assert.throws(() =>
      materials.rubricReport(
        rubric,
        rubric.rows.map(() => bad),
        [],
      ),
    );
  const scores = [4, 3, 2, 1];
  const report = materials.rubricReport(rubric, scores, ["Observed evidence"]);
  assert.equal(report.grade, "2.50/4");
  scores.forEach((score, i) => assert.ok(report.feedback.includes(rubric.rows[i][5 - score])));
  assert.ok(report.feedback.includes("Observed evidence"));
  assert.equal(materials.rubricReport(rubric, [4, 4, 4, 4], []).grade, "4.00/4");
});

test("workshop groups retain every participant and balance group sizes", () => {
  assert.deepEqual(materials.makeGroups([], 3), []);
  const names = [" Ana ", "Ben", "Cam", "Dee", "Em", "Finn", "Gia", "", "Hal", "Ian", "Jo"];
  for (const size of [2, 3, 4, 12]) {
    const groups = materials.makeGroups(names, size, () => 0.37);
    assert.deepEqual(
      groups.flat().sort(),
      names
        .map((n) => n.trim())
        .filter(Boolean)
        .sort(),
    );
    assert.ok(Math.max(...groups.map((g) => g.length)) <= size);
    assert.ok(
      Math.max(...groups.map((g) => g.length)) - Math.min(...groups.map((g) => g.length)) <= 1,
    );
  }
  for (const size of [0, 1, 1.5, 13]) assert.throws(() => materials.makeGroups(names, size));
});

globalThis.mentorshipTeachingFixture = teaching;
const { loadTeachingMaterials } = await importTs(
  "src/lib/portal/mentorship/teaching.server.ts",
  (s) =>
    s.replace(
      /await import\("\.\/teaching\.server\.json"\)/,
      "{ default: globalThis.mentorshipTeachingFixture }",
    ),
);
function client({ role = "mentor", status = "active", access = true, error = null } = {}) {
  return {
    rpc: async (_, args) => {
      assert.equal(args._user_id, "actor");
      return { data: access, error };
    },
    from(table) {
      const query = {
        select() {
          return query;
        },
        eq(_, id) {
          assert.equal(id, "actor");
          return query;
        },
        maybeSingle: async () => ({ data: { status }, error }),
        then(resolve) {
          return Promise.resolve({ data: table === "user_roles" ? [{ role }] : null, error }).then(
            resolve,
          );
        },
      };
      return query;
    },
  };
}

test("teaching notes require active approved mentor or officer access and fail closed", async () => {
  for (const role of ["mentor", "officer", "executive", "super_admin"])
    assert.equal(await loadTeachingMaterials(client({ role }), "actor"), teaching);
  for (const options of [
    { role: "member" },
    { role: "board" },
    { status: "suspended" },
    { access: false },
  ])
    await assert.rejects(loadTeachingMaterials(client(options), "actor"), /active mentor/);
  await assert.rejects(
    loadTeachingMaterials(client({ error: new Error("offline") }), "actor"),
    /verify teaching access/,
  );
});
