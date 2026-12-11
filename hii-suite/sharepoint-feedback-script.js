/* sharepoint-feedback-script.js
   Ready-to-paste feedback layer for the LOGIX Program Map.
   This is the same code that is built into
   logix_org_chart_claude.html. Paste it into that file,
   just before the "Events" section, in the first <script>
   block. Do not paste it into logix_org_chart.html.

   Where it goes in the HTML:
   - CSS: add the .fb-btn / .fb-form / .fb-note / .fb-list rules
     from the Claude copy, before </style>.
   - Header: add <button class="fb-btn" id="fbOpen"
     type="button">Give feedback</button> inside .top-in,
     after the search div. It sits in the header, so it is
     visible on both the TDLs tab and the People and org tab.
   - Modal: add <div class="tdl-modal" id="fbModal"
     role="dialog" aria-modal="true"
     aria-labelledby="fbModalTitle" hidden><div
     class="tdl-modal-card" id="fbModalCard"></div></div>
     right after the TDL modal.
   - TDL pop-out: add the "Open feedback for this TDL"
     section before the tm-foot, with <div id="fb-tdl-list">
     and a button with data-fb-tdl="<id>".
   - Roadmap: add a "Request this" button to each roadmap
     card, data-act="request", and the handler in the second
     <script> block. See the Claude copy for the exact lines.

   Hosting model: plain static .html file uploaded to a
   SharePoint document library, opened in the browser from
   SharePoint. No SPFx, no SharePoint page web part, no
   server code. _spPageContextInfo is often NOT present for
   a plain file in a library, so do not assume it. The
   digest flow below handles both cases.

   SharePoint List it expects, on the same site, exact name:
   "Logix Program Feedback"
   Columns: Title (text), TDL (text), FeedbackType (Choice:
   Correction, Add / update TDL, Dashboard request, Roadmap
   request, General), Details (multiline), RequestedBy
   (text), Status (Choice: New, In review, Done, Not doing,
   default New).

   Access rule: no extra permission gate. The page and the
   list inherit the SharePoint site permissions. Anyone who
   can open the site can view the program tab and submit
   feedback, with their own SharePoint login. Only status
   changes are limited to PMO / Max, in the list itself,
   not in this page. This script adds no extra auth check
   beyond SharePoint login. No API key, no secret, no
   hardcoded site URL. All calls use the site the file was
   opened from, found from _spPageContextInfo if present,
   otherwise from the /sites/<name> or /teams/<name> part
   of the page URL.

   If SharePoint is not available, or the list does not
   exist yet, submit returns ok false with reason
   "not-sharepoint" or "list-not-found". The form must say
   that plainly and offer a mailto fallback. Never silently
   pretend to save, and never silently save only to
   localStorage.
*/

/* ==========================================================
   Feedback layer.
   SharePoint List: "Logix Program Feedback".
   Access rule: no extra permission gate. The page and the
   list inherit the SharePoint site permissions. Anyone who
   can open the site can view the program tab and submit
   feedback, with their own SharePoint login. Only status
   changes (New, In review, Done, Not doing) are limited to
   PMO / Max, in the list itself, not in this page.
   Auth: none in this file. No API key, no secret, no
   hardcoded site URL. All calls use relative _api paths,
   so the same file works if the site URL changes.
   When not in SharePoint, submit and read-back say so
   plainly and offer a mailto fallback. They never
   pretend to save.
   ========================================================== */
const FB_LIST_TITLE = "Logix Program Feedback";
const FB_TYPES = ["Correction", "Add / update TDL", "Dashboard request", "Roadmap request", "General"];
/* Hosting model: this page is a plain static .html file uploaded
   to a SharePoint document library, opened in the browser from
   SharePoint. No SPFx, no SharePoint page web part, no server code.
   _spPageContextInfo is often NOT present for a plain file in a
   library, so do not assume it. The digest flow below handles
   both cases: use _spPageContextInfo.formDigestValue if it is
   there, otherwise POST to /_api/contextinfo to get a
   FormDigestValue, then POST to the list. That contextinfo
   call is the main path for a file in a library. */
function fbApiBase(){
  try {
    const ctx = window._spPageContextInfo;
    if (ctx && ctx.webAbsoluteUrl) return String(ctx.webAbsoluteUrl).replace(/\/$/, "");
  } catch (err){}
  const m = window.location.pathname.match(/^\/(sites|teams)\/[^\/]+/);
  if (m) return window.location.origin + m[0];
  return "";
}
function getSharePointContext(){
  try {
    const ctx = window._spPageContextInfo || null;
    if (!ctx || !ctx.webAbsoluteUrl) return null;
    return {
      webAbsoluteUrl: ctx.webAbsoluteUrl,
      userLoginName: ctx.userLoginName || "",
      userDisplayName: ctx.userDisplayName || ""
    };
  } catch (err){ return null; }
}
function isSharePoint(){
  if (getSharePointContext()) return true;
  const host = window.location.hostname || "";
  if (host.endsWith(".sharepoint.com")) return true;
  return window.location.pathname.indexOf("/sites/") === 0 || window.location.pathname.indexOf("/teams/") === 0;
}
async function getRequestDigest(){
  const el = document.getElementById("__REQUESTDIGEST");
  if (el && el.value) return el.value;
  const ctx = window._spPageContextInfo;
  if (ctx && ctx.formDigestValue) return ctx.formDigestValue;
  try {
    const r = await fetch(fbApiBase() + "/_api/contextinfo", {method: "POST", headers: {"Accept": "application/json;odata=verbose"}});
    const j = await r.json();
    return j && j.d && j.d.GetContextWebInformation ? j.d.GetContextWebInformation.FormDigestValue : "";
  } catch (err){ return ""; }
}
function fbListApi(){
  return fbApiBase() + "/_api/web/lists/getbytitle('" + encodeURIComponent(FB_LIST_TITLE) + "')/items";
}
async function submitFeedback(data){
  if (!isSharePoint()) return {ok: false, reason: "not-sharepoint"};
  const digest = await getRequestDigest();
  const body = {
    "__metadata": {"type": "SP.Data.Logix_x0020_Program_x0020_FeedbackListItem"},
    "Title": data.title || (data.tdl + " " + data.type),
    "TDL": data.tdl || "General",
    "FeedbackType": data.type,
    "Details": data.details,
    "RequestedBy": data.requestedBy || "",
    "Status": "New"
  };
  let r;
  try {
    r = await fetch(fbListApi(), {
      method: "POST",
      headers: {
        "Accept": "application/json;odata=verbose",
        "Content-Type": "application/json;odata=verbose",
        "X-RequestDigest": digest
      },
      body: JSON.stringify(body)
    });
  } catch (err){ return {ok: false, reason: "sharepoint-error", status: 0}; }
  if (r.status === 404) return {ok: false, reason: "list-not-found", status: 404};
  if (!r.ok) return {ok: false, reason: "sharepoint-error", status: r.status};
  return {ok: true};
}
async function listFeedback(tdl){
  if (!isSharePoint()) return {ok: false, reason: "not-sharepoint", items: []};
  const filter = "TDL eq '" + String(tdl).replace(/'/g, "''") + "' and Status ne 'Done' and Status ne 'Not doing'";
  const url = fbListApi() + "?$select=Id,Title,TDL,FeedbackType,Details,Status,Created&$filter=" + encodeURIComponent(filter) + "&$orderby=Created desc&$top=20";
  let r;
  try {
    r = await fetch(url, {headers: {"Accept": "application/json;odata=verbose"}});
  } catch (err){ return {ok: false, reason: "sharepoint-error", items: []}; }
  if (r.status === 404) return {ok: false, reason: "list-not-found", items: []};
  if (!r.ok) return {ok: false, reason: "sharepoint-error", items: []};
  const j = await r.json();
  return {ok: true, items: (j.d && j.d.results) || []};
}
function fbTdlOptions(selected){
  const opts = DATA.tdls.slice().sort((a, b) => a.id.localeCompare(b.id)).map(t =>
    `<option value="${esc(t.id)}"${t.id === selected ? " selected" : ""}>${esc(t.id)} ${esc(t.title || "")}</option>`).join("");
  return `<option value="General"${!selected || selected === "General" ? " selected" : ""}>General, not a specific TDL</option>` + opts;
}
function openFeedbackModal(prefillTdl, prefill){
  const ctx = getSharePointContext();
  const by = ctx ? (ctx.userDisplayName || ctx.userLoginName || "") : "";
  prefill = prefill || {};
  const card = document.getElementById("fbModalCard");
  card.innerHTML = `
    <div class="tm-head">
      <div>
        <div class="tm-kicker">Logix Program Map</div>
        <h2 id="fbModalTitle">Give feedback</h2>
      </div>
      <button class="tm-exit" data-fb-close aria-label="Close feedback form">&#10005; Close</button>
    </div>
    <div class="tm-body"><form class="fb-form" id="fbForm">
      <p class="fb-note" style="margin-top:0">Request a correction, ask for a TDL to be added or updated, request a dashboard item, or leave general feedback. ${isSharePoint() ? "It will be saved to the SharePoint list Logix Program Feedback, with status New." : "This page is not running in SharePoint right now, so the request cannot be saved to the SharePoint list. Submitting will offer an email instead."}</p>
      <label for="fbTdl">TDL</label>
      <select id="fbTdl" name="tdl">${fbTdlOptions(prefillTdl || null)}</select>
      <label for="fbType">Feedback type</label>
      <select id="fbType" name="type">${FB_TYPES.map(t => `<option${prefill.type === t ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <label for="fbDetails">Details</label>
      <textarea id="fbDetails" name="details" required placeholder="What should change, and what should it say instead?">${esc(prefill.details || "")}</textarea>
      <label for="fbBy">Requested by</label>
      <input id="fbBy" name="requestedBy" type="text" value="${esc(by)}" placeholder="Your name">
      <p class="fb-note" id="fbMsg" aria-live="polite"></p>
      <div class="tm-foot" style="margin-top:16px"><button type="button" data-fb-close>Cancel</button>&nbsp;<button type="submit" id="fbSubmit">Submit feedback</button></div>
    </form></div>`;
  const modal = document.getElementById("fbModal");
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  const first = card.querySelector("#fbDetails");
  if (first) first.focus();
  card.querySelector("#fbForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = card.querySelector("#fbMsg");
    const btn = card.querySelector("#fbSubmit");
    const data = {
      tdl: card.querySelector("#fbTdl").value,
      type: card.querySelector("#fbType").value,
      details: card.querySelector("#fbDetails").value.trim(),
      requestedBy: card.querySelector("#fbBy").value.trim(),
      title: ""
    };
    if (!data.details){ msg.textContent = "Please add a few words in Details before submitting."; msg.className = "fb-note err"; return; }
    data.title = (data.tdl === "General" ? "General" : data.tdl) + " " + data.type;
    btn.disabled = true;
    const res = await submitFeedback(data);
    btn.disabled = false;
    if (res.ok){
      msg.textContent = "Thanks, your request was saved to the SharePoint list, status New.";
      msg.className = "fb-note ok";
      card.querySelector("#fbDetails").value = "";
      if (modalTdlId) loadTdlFeedback(modalTdlId);
      return;
    }
    if (res.reason === "not-sharepoint" || res.reason === "list-not-found"){
      const why = res.reason === "list-not-found" ? "Not saved to SharePoint, list not found. The list Logix Program Feedback does not exist on this site yet." : "Not saved to SharePoint, this page is not running in SharePoint right now.";
      msg.innerHTML = why + " You can send it by email instead: <a href=\"mailto:?subject=" + encodeURIComponent("Logix Program Map feedback: " + data.title) + "&body=" + encodeURIComponent(data.details + "\n\nTDL: " + data.tdl + "\nType: " + data.type + "\nRequested by: " + data.requestedBy) + "\">send by email</a>. Nothing was saved to localStorage.";
      msg.className = "fb-note err";
      return;
    }
    msg.textContent = "Could not save to SharePoint (status " + (res.status || "unknown") + "). Check the list exists and is called Logix Program Feedback, then try again.";
    msg.className = "fb-note err";
  });
}
function closeFeedbackModal(){
  const modal = document.getElementById("fbModal");
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  if (document.getElementById("tdlModal").hidden) document.body.style.overflow = "";
}
async function loadTdlFeedback(tdlId){
  const box = document.getElementById("fb-tdl-list");
  if (!box) return;
  if (!isSharePoint()){
    box.innerHTML = `<p class="fb-note">Feedback list not available outside SharePoint.</p>`;
    return;
  }
  const res = await listFeedback(tdlId);
  if (!res.ok && res.reason === "list-not-found"){
    box.innerHTML = `<p class="fb-note">Feedback list not found in SharePoint. The list Logix Program Feedback does not exist on this site yet.</p>`;
    return;
  }
  if (!res.ok || !res.items.length){
    box.innerHTML = `<p class="fb-note">No open feedback for this TDL.</p>`;
    return;
  }
  box.innerHTML = `<ul class="fb-list">` + res.items.map(it =>
    `<li><b>${esc(it.FeedbackType || "Feedback")}</b> ${esc(it.Details || it.Title || "")}<br><span class="fb-meta">${esc(it.Status || "New")} ${it.Created ? " " + esc(String(it.Created).slice(0, 10)) : ""}</span></li>`).join("") + `</ul>`;
}
document.getElementById("fbOpen").addEventListener("click", () => openFeedbackModal(null));
document.getElementById("fbModal").addEventListener("click", e => {
  if (e.target === document.getElementById("fbModal") || e.target.closest("[data-fb-close]")) closeFeedbackModal();
  const tdlBtn = e.target.closest("[data-fb-tdl]");
  if (tdlBtn){ closeFeedbackModal(); openFeedbackModal(tdlBtn.dataset.fbTdl); }
});
document.addEventListener("click", e => {
  const tdlBtn = e.target.closest("[data-fb-tdl]");
  if (tdlBtn && !e.target.closest("#fbModal")){ e.stopPropagation(); openFeedbackModal(tdlBtn.dataset.fbTdl); }
});
