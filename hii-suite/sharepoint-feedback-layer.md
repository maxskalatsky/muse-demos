# SharePoint feedback layer for the LOGIX Program Map

Plain human guide. No em dashes in this file.

## What this tool is

The LOGIX Program Map is a consolidated view of program content that currently sits in various PDFs and PPTs, mainly the LOGIX TDL Short Sheets (GSA CUI), 73 pages, plus earlier HII Ground and procurement files. The tool is not an org chart first. HII has SuccessFactors for orgs. Do not over index the org chart. The People tab stays, thin, as a separate tab for Max's reference only.

The main point of the tool is that consolidated content, then potentially building a dashboard off the top.

The tool file is `logix_org_chart_claude.html`, the Claude copy, TDL first, 25 TDLs, 24 current plus retired 1L7, $291,708,524 current funding. The original `logix_org_chart.html` is not changed by this work.

## What the feedback layer is for

Users viewing the Program Map in SharePoint can:

- Request a correction to a TDL (wrong lead, funding, partner, description)
- Ask for a TDL to be added or updated
- Request a dashboard item
- Request a roadmap feature, using Request this in the Roadmap panel
- Leave general feedback

That request persists. It is not localStorage per user. That is the whole point.

Before this layer, the Roadmap panel saved only to localStorage, per user, per browser. Max never saw what other users requested. If the roadmap will not allow local saving, he will never know who and what features to add. The feedback layer fixes that, for a plain HTML file hosted in SharePoint.

## Hosting model: plain HTML file in a SharePoint library

This is the exact hosting model. Read it carefully, because it changes how the code works.

- The page is a static `.html` file uploaded to a SharePoint document library, opened in the browser from SharePoint.
- It is not a SharePoint page, not SPFx, no SharePoint page web part, no server code.
- The feedback form saves to a SharePoint List on the same site, using the SharePoint REST API, with the user's own SharePoint login. No API key, no secret in the file, no service account.
- `_spPageContextInfo` is often NOT present for a plain file opened from a library. Do not assume it is there. The code handles both cases, and the digest flow is described below.

## Access rule

The program tab is accessible to whoever is touching it within SharePoint.

- No extra permission gate, no separate group to request access to, no login beyond SharePoint itself.
- The page and the feedback list inherit the SharePoint site permissions. Anyone who can open the site can view the program tab and submit feedback. If a viewer can see the page, they can use the feedback form.
- Only status changes, editing or closing a request, are limited to PMO / Max. That limit lives in the list permissions, not in the page. The page adds no extra auth check beyond SharePoint login.

Otherwise the feature is useless, Max said so. Do not add a group, a password, or a second login to the feedback form.

## The SharePoint pieces needed, in order

1. A SharePoint site that the Logix audience can already open. Use the site you already use for Logix, do not create a new site just for this.
2. A document library on that site to host the HTML file. The existing Shared Documents library is fine.
3. A SharePoint List on the same site, called exactly `Logix Program Feedback`. Same site matters. The code finds the list by that name on the site the file is opened from.
4. A way to view requests: a list view, grouped by Status, then TDL. See below.
5. Optional, not required: a Power Automate flow for email notification on a new item. Submit works without it.

## The list: Logix Program Feedback

Create it as a custom list. Columns, in order:

| Column | Type | Notes |
| Title | Single line of text, built in | Example: `1C3 Correction` |
| TDL | Single line of text | TDL ID, or `General` |
| FeedbackType | Choice | Correction, Add / update TDL, Dashboard request, Roadmap request, General |
| Details | Multiple lines of text | The request itself |
| RequestedBy | Single line of text | Name, auto filled from SharePoint when available |
| Status | Choice | New, In review, Done, Not doing. Default: New |

Do not rename the list. The code calls it by name, `Logix Program Feedback`, in the REST API.

Permissions on the list:

- Break inheritance only if you need to limit status changes, and only for that. The simplest setup that meets the access rule is: leave the list inheriting site permissions, so anyone who can open the site can add an item, and tell PMO / Max that only they change Status. If your site owner wants a hard limit, create a PMO group with Edit on the list, and leave everyone else with Contribute (add, but not edit other people's items) or Edit without a status rule, and enforce the status rule by agreement, not by a second login on the page.
- Do not make the list private to Max. If only Max can see it, users cannot tell if their request was saved, and the read-back in the TDL pop-out will fail for them.

List view, for closing the loop:

- Create a view called `Open requests`, grouped by Status, then by TDL, sorted by Created, newest first.
- PMO updates Status as work happens: New, In review, Done, Not doing.
- A user sees the loop close in two places: the list view itself, and the TDL pop-out, which reads back open feedback for that TDL.

## Two options, and the recommendation

### Option A, recommended: SharePoint List plus REST API from the page

- The form in the page POSTs straight to the list with the REST API.
- No Power Automate needed to submit. Optional Power Automate flow only for email notification.
- The page can read the list back, so a TDL pop-out can show open feedback for that TDL.
- This is what is built into the Claude copy. Recommend A.

### Option B: Microsoft Forms embedded

- Simpler to set up, but feedback lives in Forms / Excel, not in a list the page can read back.
- The page cannot show open feedback for a TDL, and Max has to check Forms separately.
- Do not use B if you want the read-back, the dashboard input, or the Roadmap request path. Recommend A.

## Exact steps to set it up in SharePoint

You need to be a site owner on the Logix site. No other admin knowledge is assumed.

### Step 1. Create the list

1. Open the Logix SharePoint site in your browser.
2. Click the gear, Site contents, then New, List.
3. Choose Blank list. Name it exactly `Logix Program Feedback`. Click Create.
4. In the list, click the gear, List settings.
5. Add the columns from the table above, one at a time, with Create column. For Choice columns, type the choices one per line, and set the default for Status to `New`.
6. Leave Title as it is. Do not delete it.

### Step 2. Create the Open requests view

1. In the list, click All Items, then Create new view.
2. Name it `Open requests`.
3. Group by: first Status, then TDL. Sort by: Created, newest first.
4. Save it, and make it the default view if you want users to land on it.

### Step 3. Upload the HTML file

1. Open the document library on the same site, for example Shared Documents.
2. Upload `logix_org_chart_claude.html`. Do not rename it to something else unless you are prepared to update any links to it.
3. Do not upload the original `logix_org_chart.html` as well unless you mean to. The Claude copy is the one with the feedback layer.
4. Share the file the same way you share the site. Do not set separate permissions on the file. It inherits the library, which inherits the site. That is the access rule working as intended.

### Step 4. Open the file from SharePoint and test

1. In the library, click the file name to open it in the browser. It should open from SharePoint, with a URL like `https://<tenant>.sharepoint.com/sites/<site>/Shared Documents/logix_org_chart_claude.html`.
2. Click `Give feedback` in the header. The form should open.
3. Pick a TDL, pick Correction, write `Test, please ignore, Max testing feedback`, put your name in Requested by, and submit.
4. You should see: `Thanks, your request was saved to the SharePoint list, status New.`
5. Open the list `Logix Program Feedback` in a new tab. Your test item should be there, Status New, with your name and TDL.
6. In the page, open that TDL pop-out. Under `Open feedback for this TDL` you should see your test item.
7. In the list, change that test item Status to `Done`, then delete it, or leave it Done so it no longer shows as open in the pop-out.
8. Test the Roadmap path too: open the Roadmap panel, pick any card, click `Request this`. The feedback form should open with type `Roadmap request` and the card title already in Details. Submit it, and check it lands in the list with FeedbackType `Roadmap request`.

If step 5 fails, see the failure section below before changing anything else.

## How the page connects

When the page is hosted in SharePoint, it uses the SharePoint REST API with the user's own SharePoint login. No API key, no service account, no secret in the page.

- List endpoint: `/_api/web/lists/getbytitle('Logix Program Feedback')/items`, built from the site the file was opened from. No hardcoded site URL, so the same file works if the site URL changes.
- How the site URL is found, in order: `_spPageContextInfo.webAbsoluteUrl` if present, otherwise the `/sites/<name>` or `/teams/<name>` part of the page URL, otherwise a relative path. For a plain file in a library, the second case is the common one, because `_spPageContextInfo` is often absent.
- How the request digest is got, in order: an `__REQUESTDIGEST` hidden field if present, otherwise `_spPageContextInfo.formDigestValue` if present, otherwise POST to `/_api/contextinfo` to get a `FormDigestValue`, then POST to the list with header `X-RequestDigest`. That contextinfo call is the main path for a file in a library. Do not assume `_spPageContextInfo` is always present.
- Auth: the browser sends the user's SharePoint login with the fetch call, because the page was opened from SharePoint. The code adds no extra auth check beyond SharePoint login.
- Read-back: `GET` on the same list, filtered to `TDL eq '<id>' and Status ne 'Done' and Status ne 'Not doing'`, newest first, top 20. That is what the TDL pop-out shows.

What happens when opened locally, or not in SharePoint:

- The form still opens, and it says so plainly: this page is not running in SharePoint right now, so the request cannot be saved to the SharePoint list. Submitting offers an email instead.
- The TDL pop-out says: `Feedback list not available outside SharePoint.` It does not show fake numbers.
- Nothing is saved to localStorage as if it were saved to SharePoint. Local saving is never presented as a SharePoint save.

## How requests are kept, and how they close the loop

- One list item per request. Title, TDL, FeedbackType, Details, RequestedBy, Status, Created.
- Status values: New, In review, Done, Not doing.
- Who can change status: PMO / Max only, by agreement and by list permissions if the site owner sets them. Viewers can add, they do not close their own requests.
- How a request closes the loop: PMO updates Status in the list. The user sees it in the `Open requests` view, and the item stops showing as open in the TDL pop-out once it is Done or Not doing.
- The Roadmap panel is local only for the user's own view. Dragging a card, marking it done, or moving it saves only on that machine, in localStorage. A roadmap request only reaches Max when the user clicks `Request this` on a card, which opens the feedback form with type `Roadmap request` and the card title already filled in, and submits it to SharePoint. A local change alone does not reach him. The Roadmap panel says this in its header, so users are not misled.

## What NOT to do

- Do not put GSA CUI TDL content into Forms, email, or a public list. The feedback list holds requests about the content, not the content itself. Details should say what is wrong and what it should say instead, not paste whole short sheets.
- Do not keep the list on a different site from the page. The code finds the list on the same site the file was opened from.
- Do not store passwords, API keys, or service account credentials in the HTML. There are none in this file, and none are needed.
- Do not add a separate permission group for the feedback form. If a viewer can see the page, they can use the form. That is the access rule.
- Do not silently save to localStorage and call it feedback. If SharePoint is not available, or the list does not exist yet, the form must say so plainly and offer the email fallback.

## Failure cases, and what they mean

- `Not saved to SharePoint, this page is not running in SharePoint right now.` You opened the file from your local machine, or from GitHub Pages, not from SharePoint. Open it from the SharePoint library instead, and test again. Use the email fallback if you need to send it now.
- `Not saved to SharePoint, list not found. The list Logix Program Feedback does not exist on this site yet.` The page is in SharePoint, and your login worked, but the list is missing, or its name is not exactly `Logix Program Feedback`, or it is on a different site. Create the list on the same site, with that exact name, and try again.
- `Could not save to SharePoint (status 403).` Your login worked, but you do not have permission to add to the list. Check the list permissions, and that the list inherits the site. Do not fix this by adding a service account to the page.
- `Could not save to SharePoint (status 400).` The list exists, but a column name or type does not match what the code sends. Check the column names in the table above, especially `FeedbackType`, `RequestedBy`, and `Status`, and check the list item entity type if you renamed the list when you created it.

## Dashboard note

The feedback list is also the input for the future dashboard layer, so do not design the list only for one-off comments.

- Count of open requests by TDL: filter Status not Done / Not doing, group by TDL.
- Count by type: group by FeedbackType, Correction, Add / update TDL, Dashboard request, Roadmap request, General.
- Count by status: group by Status, to show what is New, In review, Done, Not doing.
- Who requested what: RequestedBy and Created, so Max can see who asked for a feature and when, which is exactly what the local-only Roadmap panel could not do.

That is why the list has TDL, FeedbackType, RequestedBy, and Status as separate columns, not just a free text Details field. A dashboard can read those columns straight from the list, the same way the TDL pop-out reads them now.

## What was built, and where

- Feedback layer in the Claude copy: `logix_org_chart_claude.html`. Give feedback button in the header, on both tabs. Feedback form as a modal, like the TDL pop-out. TDL dropdown populated from the page TDL data, plus General. Feedback type dropdown, Details, Requested by auto filled from SharePoint when available. Submit to the list, read-back in the TDL pop-out. Roadmap Request this path. Local fallback with mailto, never silent.
- Ready to paste script: `sharepoint-feedback-script.js` in the same files folder as this guide. It matches what is built into the Claude copy.
- Original `logix_org_chart.html` was not changed. Nothing was pushed to GitHub. Max decides on hosting.
