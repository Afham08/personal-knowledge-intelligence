# Personal Knowledge Intelligence

PKI is a privacy-first Chrome and Brave extension that connects a learning goal to syllabus topics, lecture notes, past questions, web tutorials, active recall and revision. A structured objective helps a student choose what to study next and see the evidence behind that recommendation. Ordinary Knowledge Spaces remain available for open-ended reading.

## Prepare for a university subject

1. In **Spaces**, create or select a subject space. Open **Add study objective**, enter the learning goal, optional exam date and daily minutes, then save.
2. Open **Syllabus and roadmap**. Import a selectable-text PDF, paste the syllabus, capture a syllabus webpage, or enter topics manually. Review the headings, subtopics, familiarity and duration before choosing **Confirm topics**. Each imported topic retains a source reference.
3. Select a study topic and open **Topic materials and evidence**. Import lecture notes, then choose **Suggest topic material** or select a passage yourself. Read it before confirming. Eligible evidence includes saved passages, notes, highlights, cached analysis references and recall material.
4. In **Previous-year question bank**, select one or more PDFs. For each paper, check question numbering, wording, session, marks, topic and page against **Original extracted pages**. Tick **Confirm this mapping** where appropriate, then **Save reviewed paper**. You can correct a paper later. Exact wording and possible similarity are labeled separately.
5. On **Home**, select the subject space and choose **Study now**. Read the recommendation reasons, open supporting material, answer a past question from memory and record the attempt. Use the reader for local analysis or recall. Mark a topic studied when ready, then move to the next recommendation. On a tutorial webpage, click the toolbar icon and choose **Compare current webpage to objective** to map a page or selection.
6. Return to **Spaces → Progress, gaps and estimated schedule** to inspect coverage, check estimates or export the Markdown report. **Settings → Export backup** preserves objectives, original imported text, mappings and recorded activity locally.

**Five-minute offline demo.** In Spaces expand **Try a Computer Networks study objective**. Inspect the routing recommendation and its mapped lecture note, compare the two clearly fictional papers, answer from memory, then mark the demo topic studied. Inspect the checksum resource gap. Reset the example to start again. For a guided walkthrough with your own documents, open the **Prepare for an exam** tutorial in Settings.

### How the navigator works

The optional objective lives inside its Knowledge Space. PDF.js extracts bounded selectable text and original page offsets locally. The roadmap and paper parsers propose editable rows. Topic assignments refer to stable IDs, and evidence snapshots point back to shared resources. Confirming a paper and attaching its document use a single locked local-storage update. Older libraries can be opened without conversion. Back up before changing extension folders.

Recommendations use explicit pins, due practice on mapped resources, studied status, confirmed paper counts, printed marks and material availability. The estimated schedule divides unfinished topic estimates across the daily budget. Historical questions describe only the imported papers. Estimated minutes do not measure time spent. The report lists actual actions and corrected recall ratings. Session completion markers are available for new completed revision sessions.

Columns, scanned pages, tables and unusual numbering can need manual transcription or external OCR. Missing marks and sessions stay unspecified. Similarity and semantic retrieval are suggestions for review. With local AI enabled and an existing embedding index, matching can use mapped passages by meaning. Keyword matching works offline. A passage reference lets the reader inspect evidence; an AI explanation still needs checking. No additional browser permissions, accounts or cloud endpoints are required.

## First five minutes

On first launch, choose **Start guided tutorial** to create a Knowledge Space and save one public article, **Explore demo Knowledge Space** to try PKI offline, or **Explore on my own** to dismiss the welcome. A space is a collection organized around one learning goal.

![First-run welcome in a 320px Brave panel with three ways to start](docs/tutorial-welcome.png)

1. For a hands-on introduction, choose **Start guided tutorial → Show me where**. Name a space and create it. Open a public article, click the extension toolbar icon, then capture and save it in Home. The guide advances when the action succeeds.
2. For an offline introduction, open **Python fundamentals · Demo** in Spaces. Search three short readings on lists, loops and conditions. Inspect a sample annotation, follow a connected concept and compare a practice answer with the written example. All sample analyses and feedback are illustrative. Only the preference to show the demo persists. The demo creates no personal library, AI or revision records.
3. Open **Settings → Help and tutorials** to resume, restart, choose an optional module or remove the demo. **Practical example** explains a step in context. **I did this**, **Skip step**, **Back a step** and **Pause tutorial** give you control when the required page, file or local model is unavailable.

**Choose a workflow.** A student can import lecture PDFs, search by page, then use optional AI to generate revision questions. A developer can highlight documentation and find a saved passage while reading another article. A researcher can compare source passages, inspect relationships and export linked Markdown. Capture, import, notes, keyword search, the demo, backups and previously saved practice work without Ollama. Generating fresh analyses, chat responses and answer checks requires local AI.

## What you can do

| Destination | Implemented workflow |
| --- | --- |
| Home | Capture the current article, save a selected highlight with a color and note, restore highlights, request related saved material, resume reading or start daily revision. |
| Spaces | Set a learning goal, review progress, ask questions across saved sources, compare passages, and explore connections in a filtered graph or keyboard-accessible list. |
| Library | Search resources and passages, import a local text PDF, inspect extracted pages, edit notes and highlights, and study saved analyses offline. |
| Settings | Choose system, light or dark appearance, configure local generation, build or clear the optional embedding index, inspect storage estimates, export Markdown or JSON, merge backups and manage data. |

## Architecture

WXT builds a Manifest V3 extension with a React and TypeScript side panel. Readability extracts plain text from an isolated copy of a webpage. The highlight script maps a selection to document text and paints ranges with the CSS Custom Highlight API. PDF.js runs a bundled worker on user-selected file bytes. Browser-local storage holds the shared resource library, space assignments, annotations, study events, chat history and derived caches. The graph is SVG with a list alternative. Markdown ZIP export uses fflate.

```mermaid
flowchart LR
  Tab[User-selected browser tab] --> Capture[Extract text or anchor selection]
  File[User-selected PDF] --> Worker[Local PDF worker]
  Capture --> Library[Resource library and space memberships]
  Worker --> Library
  Library --> Retrieval[Scoped passage retrieval]
  Retrieval <--> Index[Optional local embedding index]
  Retrieval --> Chat[Space chat and source inspection]
  Chat <--> Ollama[Ollama on loopback]
  Library --> Study[Analysis and recall]
  Study <--> Ollama
  Study --> Review[Offline revision queue]
  Library --> Graph[Knowledge graph]
  Study --> Graph
  Library --> Export[Markdown and JSON export]
```

**Three design decisions shaped the implementation.** Articles shared across spaces use a stable resource identity, while each space keeps its own notes. Retrieval checks membership before ranking material and rechecks the cited text before displaying a saved answer. Revision dates are computed from persisted attempts and corrections so a user can override an assessment without erasing its history.

![Knowledge graph in a narrow, dark side panel showing two orchard resources, a local PDF, a saved highlight, a concept and their space memberships](docs/knowledge-graph.png)

The screenshot uses synthetic study material in a real Brave profile. Solid lines show stored relationships. Dashed lines identify AI-derived concepts; readers can inspect the underlying study material.

## Highlight, import, connect and export

1. Select text on a readable webpage. In **Home → Highlights and related knowledge**, check the selected space, choose a color, add an optional note and save. PKI saves the parent article when needed. On a later visit, click the toolbar icon and choose **Restore highlights on this page**. Ambiguous or missing anchors keep their saved text. Edit or delete them under **Library → Saved highlights**.
2. **Find related knowledge** searches your saved excerpts using the current page title and opening text. Review the matching source, its spaces and associated studied concepts. This action runs on request; no site-wide permission or background browsing monitor is required.
3. In **Library → Import local PDF**, choose an unlocked file containing selectable text. PKI keeps extracted text, title and original page numbers. Re-importing identical file bytes into the same space reuses the resource. Original file bytes stay outside the library. Limits are 20 MiB, 500 pages and 100,000 stored characters. Scanned pages require external OCR; complex layouts or unusual fonts can yield imperfect text order.
4. Under **Spaces → Knowledge graph**, filter the space, search labels, click a node, pan or zoom. Use the node list and adjacent-resource buttons with a keyboard. The drawing shows up to 32 nodes at once; the matching list remains available.
5. **Settings → Storage and Markdown export** downloads one resource as a Markdown file, or a space/library as a ZIP with linked resource and space directories. Notes, highlights and matching validated analyses accompany the resource. Space-specific exports limit cached analyses to the matching current goal. Use the JSON backup to restore PKI-specific history. Export before deleting a resource, clearing a cache or resetting the profile.

## Install the beta in Chrome or Brave

1. Extract `pki-0.4.0-beta.1-chrome-mv3.zip` into a dedicated folder. Open the folder and check that `manifest.json` is directly inside it.
2. Open `chrome://extensions` or `brave://extensions`, enable **Developer mode**, select **Load unpacked**, and choose that folder. Use a Chromium browser version 116 or newer with side-panel support.
3. Pin **Personal Knowledge Intelligence** in the Extensions menu. On an ordinary article page, click the toolbar icon to open the panel and grant temporary access to that tab.

**Upgrading an unpacked installation:** Keep the same browser profile and extension folder. Export a backup from Settings first if your installed version supports it. Close the panel, replace the production files in that folder, and click **Reload** on PKI's extensions card. Removing the extension can erase its storage. Loading from a different path can create a different extension ID.

## From reading to review

1. Under **Spaces**, create a Knowledge Space with a name and learning goal. On **Home**, choose **Capture article**, select the space and save. The same URL can belong to multiple spaces with an independent note in each.
2. Choose **Open saved article**, or return later through Home or **Library**. Library supports searching, filtering by space, editing notes, reading extracted text and opening the original page. The optional quick start can be skipped and reopened in **Settings**.
3. With local AI enabled, choose **Analyze with AI**. Read the summary, relevance, limitations and concepts. Expand **View passages sent to Ollama** to see exactly which excerpts were used. For long articles PKI takes up to eight 400-character excerpts across the text, weighing goal relevance, distinct vocabulary and concluding material. Capture itself is capped at 100,000 characters.
4. Choose **Go to recall**. Write an answer, then choose **Check my answer** for qualitative feedback or **Reveal expected answer** for self-review. Open the source and decide whether the explanation fits. Drafts persist locally as you type. Editing an answer allows another check. A previously checked identical answer can show its saved feedback.
5. Return to the article and choose **Open saved analysis** even when Ollama is stopped or AI is disabled. The saved review identifies its model and goal. To generate fresh material for a changed goal, select the new goal and analyze. In **Spaces → Learning progress**, see distinct articles studied, questions attempted, dated answer checks and related concepts to revisit. Revisiting a result does not create an extra article or question.
6. In **Settings → Backup and restore**, choose **Export backup**. The readable JSON includes your library, notes, goals, written answers, history and cached results. Treat it as private. To restore, select the JSON file and read the number of restored and skipped records. PKI validates the whole backup before merging. Existing records win on conflicts. Repeated imports skip duplicates. Permissions and AI settings are configured separately.

## Study across articles

- **Spaces → Study this space** retrieves passages from that space's saved articles. Ask a question or open **Cross-article insights** to look for recurring concepts, related articles, complementary explanations, possible contradictions or gaps. Expand a reference to inspect the exact saved text and open its article. A response covers up to six retrieved passages. Confirm its interpretation, particularly with a small model. The panel keeps up to 30 generated turns per space and offers **Clear space history**.
- **Library → Search saved passages** searches article bodies and titles within the active library filter. It works offline by keyword. For semantic matching, install the optional embedding model with `ollama pull nomic-embed-text`, enable local AI and choose **Settings → Update index**. Search reports which method ran. The generation model writes answers; the embedding model converts text to vectors for retrieval. PKI never installs either model.
- **Home → Daily review** and **Spaces → Space revision** replay saved questions offline. Reveal the answer and source, then self-assess. Incorrect schedules one day, Partially Correct two days, and consecutive Correct ratings progress through 3, 7, 14 and 30 days. Unable to Assess leaves the previous schedule in place. Open the attempt history to override a rating. New questions become due immediately. Reopen an older saved analysis once to add all its questions; existing drafted or assessed questions are already available.
- **Backup and restore** now includes space chats, evidence snapshots, review cards and rating history. Existing version 1 backups import into version 2. Existing records still take precedence. Derived embedding vectors are omitted; use **Update index** after restoration.

Chunks use article IDs and character offsets. PKI caps the index at 512 quantized passage vectors across the library. Remaining passages stay searchable by keyword. Settings can cancel an indexing run after completed batches or clear the derived index. Source edits, removed articles and model revision changes invalidate the affected vectors. Searches retrieve from current space memberships. The size cap and bounded context mean answers may miss relevant material.

## Enable optional local AI

Install Ollama, then download a model with `ollama pull qwen3:4b` or `ollama pull qwen2.5:1.5b`. Model installation requires internet access and disk space. In PKI Settings copy the exact extension origin, such as `chrome-extension://YOUR_EXTENSION_ID`. Use your actual ID in the commands below. Bind Ollama to loopback, disable cloud inference, and allow that single origin. Restart the server for environment changes to take effect.

**Windows, PowerShell.** Quit the Ollama tray application first. Leave this terminal open while using AI.

```powershell
$env:OLLAMA_HOST = "127.0.0.1:11434"
$env:OLLAMA_NO_CLOUD = "1"
$env:OLLAMA_ORIGINS = "chrome-extension://YOUR_EXTENSION_ID"
ollama serve
```

**macOS, Ollama app.** Quit the app, run the following in Terminal, then relaunch Ollama. The variables apply to the current login session.

```sh
launchctl setenv OLLAMA_HOST "127.0.0.1:11434"
launchctl setenv OLLAMA_NO_CLOUD "1"
launchctl setenv OLLAMA_ORIGINS "chrome-extension://YOUR_EXTENSION_ID"
```

**Linux, systemd installation.** Run `sudo systemctl edit ollama.service`, add the following service override, then run `sudo systemctl daemon-reload` and `sudo systemctl restart ollama`.

```ini
[Service]
Environment="OLLAMA_HOST=127.0.0.1:11434"
Environment="OLLAMA_NO_CLOUD=1"
Environment="OLLAMA_ORIGINS=chrome-extension://YOUR_EXTENSION_ID"
```

In PKI **Settings**, choose **Enable local AI**, approve local Ollama access, test the connection and select the installed model. Windows was used for beta inference checks. macOS and Linux steps follow Ollama's environment configuration guidance. [Ollama FAQ](https://docs.ollama.com/faq)

## Troubleshooting and limits

| Symptom | What to check |
| --- | --- |
| A highlight cannot be located | Open its original URL, click the toolbar icon and restore again. If the quote changed or matches several locations, the Library still has your saved text and note. |
| PDF import fails or text is missing | Use a recent Chromium build, an unlocked file and selectable text. Broken PDFs and scans need repair or external OCR. The beta was browser-tested on Chromium 158. |
| Capture is unavailable or empty | Click PKI's toolbar icon on the article tab. Browser settings pages, unsupported viewers and pages without readable prose may be unavailable. |
| Ollama is unreachable or denies the origin | Confirm the server is running on 127.0.0.1:11434, the origin matches this installation, and local access is granted. Restart Ollama after changing its environment, then test the connection. |
| No eligible model | Run `ollama list`, install a local chat model, then refresh in Settings. Update Ollama if it lacks local-only model routing. |
| Analysis times out, is truncated or returns unusable evidence | Cancel or retry after the model is loaded. Close competing workloads or choose another installed model. PKI makes at most one repair attempt for invalid analysis. A failed check leaves the written draft available. |
| Older review is missing from the offline list | The cache holds up to 30 results. For the previous analysis format, open the unchanged article and analyze once with the original goal and installed model revision so PKI can identify the cache entry. |
| Draft or backup write fails | Check browser storage and free disk space. Export a backup before removing the extension or switching profiles. Import accepts PKI JSON up to 12 MiB. |

A reference opens a real supplied passage. Whether it supports a particular interpretation still requires judgment. Small models can omit details, misjudge an answer, or repeat ideas in different words. Progress records activity and model feedback. It cannot establish mastery. Cached reviews and progress live in one browser profile. There is no automatic cross-device sync.

## Project status and lessons

Version 0.3.0-beta.2 concluded planned feature development as an unpacked portfolio beta. Browser tests exercise the extension UI, including capture, recall, offline reopening, revision, multi-source chat, incremental indexing, backup restore, native highlights, PDF extraction, graph rendering and Markdown export. Those browser tests use fixture model responses. Live generation and assessment were exercised separately on qwen3:4b and qwen2.5:1.5b. The smaller model can abstain on a question that the larger model answers using both sources. Local semantic indexing requires an installed embedding model; the final verification machine had only generation models.

Three lessons emerged from testing: an exact passage reference makes an answer inspectable without proving it correct; a saved quote is more durable than a DOM position on a changing webpage; and separating primary data from derived indexes makes offline use and recovery practical. PDFs with inaccessible text, ambiguous highlight locations and incomplete model answers are explicit product limits. No public store publication or project license has been approved.

## Build and verify

Use Node.js 24, npm and Python 3. On Windows PowerShell, use `npm.cmd` if script execution is restricted.

```sh
npm ci
npm run typecheck
npm test
npm run package
```

The build directory is `.output/chrome-mv3`. Packaging validates manifest metadata, assets, required icons and archive contents, then writes `.output/pki-0.4.0-beta.1-chrome-mv3.zip`. If your system names Python `python3`, run `npm run build` followed by `python3 scripts/package.py`. CI runs type checking, the fixture-based test suite and packaging. For the headless integration check, set `PKI_TEST_BROWSER` to a Brave or Chrome for Testing executable and run `npm run test:browser` after building. This uses a disposable profile, a local webpage, fixture AI responses and a test-only local host grant. Live model inference is checked separately.

See the [privacy policy](PRIVACY.md), [beta release notes](CHANGELOG.md), [contribution guidelines](CONTRIBUTING.md) and [store submission checklist](docs/store-submission.md). The owner has yet to select a license for PKI's original code. Bundled dependency notices are included in the distribution.
