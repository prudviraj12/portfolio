# Art direction

The creative brief is the authority. This file records how it was interpreted, so that eleven pages by different hands
still feel like one site. All of them are built. Use this file to judge changes: if a page loses its one memorable move, or
starts to resemble another page, the change is wrong.

## One idea

There is one piece of liquid metal. It becomes the thing you are about to visit, and on each page it becomes something
you can use. Every page answers three questions in this order: what am I looking at, what can I do with it, what did
Prudvi learn.

Each page needs **one** memorable move that belongs to its subject and to no other page. Everything else is quiet.

## Rules for every page

**Composition.** No page may share its opening layout, its section rhythm or its way of showing "how it was built" with
another. If two pages would look alike with the colours removed, one of them is wrong. Avoid grids of equal cards, rows
of pills, three columns with icons, badges, decorative numbers ("01", "02"), dividers for their own sake, and boxes
inside boxes. Prefer one strong element per screen, real asymmetry, and generous empty space around it.

**Type.** The grotesk does almost everything. Monospace is for data that really is code, a time, a token or a reading,
never for decoration. Sentence case everywhere, no spaced capitals. A small line above a headline is allowed once per
page, in the opening. Sizes, tracking and rhythm come from the tokens in `globals.css`. Long text stays under about
36rem wide. No text below 12px, body text never below 16px.

**Words.** All copy comes from content. Interface labels are plain, specific and short, and say what happens next
("Send to archive", not "Submit"). No exclamation marks, no em dashes, no slogans, no praise. A simulation always says
that it is one, next to the thing itself.

**Colour.** One world per page: a ground, an ink, one accent. The accent marks what can be used or what just changed.
Glows only where something really emits light. No gradients on text. Contrast is at least 4.5:1 for text and 3:1 for
controls, checked, not guessed. A state is never shown by colour alone.

**Rooms.** Every page stands in a room that belongs to its subject and changes while the visitor scrolls. A plain field of
one colour is only right when it is the design, like the cobalt of Digital Xerox. The room is quiet behind text: it
loses contrast there, never the text. Rooms never repeat: a hospital corridor, the inside of a phone, a space of
threads, a hall of paper, a mine, a print shop, a study with books, a window at night.

**Glass** is for controls only.

**Objects.** Things look like what they are made of: metal reflects the studio, paper has a soft shadow and slightly
warm fibres, glass has an edge. Shadows agree on one light from the upper left. Lines and strokes have one weight per
drawing. Drawings are original.

**Motion.** Motion explains a change of state or a change of place. Things leave to somewhere and arrive from somewhere.
Scroll drives scenes directly and works backwards. Nothing loops for attention, nothing moves while someone is reading
next to it, nothing traps or hijacks scrolling. Starts are quick, endings are soft. Interactions answer within 100 ms.

**Demonstrations.** They must be worth playing with twice: a real decision, a visible consequence, a way back. Every
gesture has a button. Everything has a reset. Results are announced politely to screen readers. Rules live in a pure
module with tests.

**Phones** get their own composition, not a stacked desktop. One thumb, 44px targets, no sideways scrolling, nothing under
the dock, and the object still impressive at 360 pixels.

**Reduced motion and static mode** are complete versions. Reduced motion shows finished states and changes them
instantly. Static mode has no canvas at all, so the page needs its own drawn stand-ins.

## The pages

### OPD Triage Assistant: one line, three meanings

White, blue, red. A heartbeat trace opens into a white page and turns out to be a queue in which one person cannot wait.
Horizontal composition.

### Gallery Organizer: go inside the phone

Dark lavender outside, light lavender inside (ground near `#EFEAFB`, ink `#1B1430`, one deep violet for actions).
The photos carry all other colour. Diagonal opening: the phone stands tilted right of the middle, prints float around it at
very different depths, some leaving the window.

While scrolling, the prints fly into the phone's screen and take their places in its grid, the phone turns to face the
visitor and grows until its screen is the window. Now the visitor is inside, and nothing leaves the phone from here on.
The thumbnails on the screen are the thumbnails of the page. At the end the page shrinks back into the phone.

- _Before and after_: a range slider sorts the mixed gallery into two places. Pictures travel between both layouts, so
  dragging back and forth is the comparison.
- _Sort_: one picture at a time, large. Send it to the archive or keep it, by dragging, by button or by key. Undo is
  always one press away. Then the archive is checked file by file, and anything in it can be brought back.
- _Built_: a phone lying on its side holds all five steps. Outside it there is only a network that is not connected.
- Ten original pictures made for this site. Five study documents, five memories. No faces, no brands, no real names.

### Freelens AI / HindsightOps: a memory with walls

Black and electric violet. Symmetrical opening like a title card: the core alone in the middle, name below it, statement
and actions left and right. While scrolling, its shells open and threads reach out to documents.

- _Ask the agency_: choose one of three briefs. Threads run from the core to the documents that matter, the sentence that
  was used lights up in each, and the example answer is written with references that lead back to them. One brief has no
  answer in memory. The assistant says so, the visitor adds the missing fact, and asking again works. Those are the three
  real verbs: retain, recall, reflect.
- A second agency has its own memory. Switching to it makes the first one's documents unreachable, which is the point.
- _Built_: a cross-section of the core. Membership in PostgreSQL is the outer wall, memory in Hindsight is the inside.
  Object storage is drawn dashed, because upload is not built yet.

### Ledgerly: one receipt runs down the page

Charcoal desk, ivory paper, emerald ink. The coin turns on its edge and becomes the light bar of a scanner. It travels
down an ivory receipt while the visitor scrolls, and every field it passes is copied into a ruled ledger beside it.
Vertical composition: paper on one side, ledger on the other, all the way down.

- _Follow one receipt_: three samples. One is clean, one is over the policy limit, one has been claimed before. The checks
  say pass or review, with a reason. Then the visitor acts as manager and as finance. Only valid next steps are offered,
  an override needs a written reason, and the ledger keeps every entry. At the end the coin comes back as the payment.
- _Built_: a sequence drawing on ledger lines. Four columns, time runs down, one claim travels between them.

### CoalTrack AI: it is dark until you look

Graphite, warm black, amber lamp light. The helmet's lamp follows the pointer or the finger. While scrolling the helmet
comes forward and passes over the visitor's head: now the lamp is theirs. A cutaway mine descends past a depth scale, and
the lamp reveals rock, coal seam, props and rails.

- _Switch on the lamp_: sensors are buttons, always visible. Choose one, change its reading, and when the risk score
  passes the invented limit the zone and the message change. A role selector shows what each of the five roles is told.
- Severity has one scale in the whole page: low, medium, high, critical. Each has a word, a shape and a colour.
- _Built_: one fact, seen by five people. Choosing a role redacts what that role may not see.
- "Simulation" is written on the mine itself, not only under it.

### Digital Xerox: a poster that folds into an order

Flat and graphic, two inks: cobalt `#1D3FD1`-like and warm paper `#F3EAD8`-like, plus black. Halftone, overprint and a little
misregistration are the texture. The only page that opens on a full field of colour. The metal sheet settles flat, turns
into paper and unfolds into the order form.

- _Place a print order_: three sample documents with real page artwork. Black and white becomes a true halftone, colour
  prints in inks. Copies change the total, and the sum is written out so it can be checked. Placing the order tears off a
  token. The queue moves: pending can be cancelled, printing cannot, completed is collected at the counter.
- _Built_: a leaflet that unfolds into six panels, one step on each.

### About: a card that opens

Platinum on near-black. The monogram flattens into an identity card that can be tilted by dragging and turned by a real
Flip button. Front: name, Hyderabad, CSE. Back: languages, interests, availability. While scrolling, the card unfolds like
an accordion into four full-width platinum bands, one statement on each. Then three short chapters: notes among photos,
connections that light up, and a football that can be kicked and that knocks over code symbols. It ends with the motto,
alone.

### Skills: six clusters, one conversation

Violet. The sculpture separates into six translucent clusters, 22 named nodes in all. Focus lights the relations of a node
and quiets the rest. Selecting opens the node: what it is for, where it was used, links to those projects. Python is the
largest thing on the page. A Graph and List switch gives identical information, and phones start with the list.

### Achievements: gold writes the line

Champagne gold on black. The trophy's skin opens and leaves as gold dust, which writes the timeline while the visitor
scrolls. Events hang on it like exhibits with their own colours and typography, lit from above. A frame shows a certificate
only when the owner attached one, otherwise it stays a typographic poster. Finathon hangs apart from the dated line. The
last frame is empty, drawn in dust: the next milestone is still being written.

### Education: a book that behaves like one

A study at night, shelves, one lamp. Emerald cloth, cream pages, real thickness, all of it geometry. The cover swings on its
spine, a sheet bends like paper, shows its other side and drops a shadow on the page below. It can be taken by its
corner, by mouse or finger: half a pull falls back, a whole one or a flick turns it. What is printed on a moving sheet is
the text of the document in the same place, and the text on resting pages is real text. Next and Previous always work,
phones read one page at a time. The countdown exists only when a date does. After the last page the book closes and
stands on the desk again. With reduced motion the pages change at once.

### Coding: a city of days

Cyan and warm lamp light. A window at night with blinds, in front of it a desk. The brackets scatter into a city: one building per day, height is activity. It can be turned by dragging, keys
or buttons, and a calendar with real focus says date and count. A flat heatmap shows the same data. Languages, repositories
and stars are typographic, not a dashboard. LeetCode shows only what is known, and says when and from where. A missing number is one short
sentence and a link, never an error message. The terminal is a toy with a fixed list of commands. The keyboard under it
presses the keys that are typed.

### Contact: from an envelope to the world

Amber. The envelope becomes a dark metal Earth with land in relief and one warm light at Hyderabad, next to the time there.
The envelope unfolds into the letter. After the message is really stored, the letter folds into a paper plane and flies
around the globe. It ends with the motto and the way home.
