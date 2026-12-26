// Real repository Q&A and verified source excerpt for HeroInspectPanel.
// Unit test `test/landing.test.js` asserts every line matches `repogpt-backend/app/main.py`
// at the exact `startLine` + index offset on disk.

export const HERO_PANEL_DATA = {
  repoName: "nitish-creat/RepoGpt",
  question: "Where are CORS origins configured in RepoGPT?",
  answerLead: "CORS middleware is registered inside create_app() using ",
  answerCodeInline: "settings.cors_origins_list",
  answerTail:
    " along with a localhost origin regex for local development.",
  citationTag: "app/main.py:40-46",
  source: {
    path: "repogpt-backend/app/main.py",
    displayPath: "app/main.py",
    startLine: 39,
    highlightStartLine: 40,
    highlightEndLine: 46,
    lines: [
      "    # Allows configured frontend origins to call this API from the browser",
      "    application.add_middleware(",
      "        CORSMiddleware,",
      "        allow_origins=settings.cors_origins_list,",
      String.raw`        allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",`,
      '        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],',
      '        allow_headers=["Authorization", "Content-Type"],',
      "    )",
    ],
  },
};
