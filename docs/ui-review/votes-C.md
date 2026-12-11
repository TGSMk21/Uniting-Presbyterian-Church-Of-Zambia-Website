U-1 | agree | Content hidden at opacity 0 until an observer fires shows as blank sections in every capture and on slow phones; visible-by-default is a floor issue.
U-2 | agree | Verified: globals.css asks for literal 'Playfair Display' and 'Cormorant Garamond' that next/font/local never registers, so sermon pages and the 404 render in Times.
U-3 | agree | The app's Newsreader and Libre Franklin are the strongest identity asset; putting them on the web and dashboard makes three surfaces one church and drops a font family.
U-4 | agree | The one coloured italic word repeated in 15+ headings is the clearest template tell on the site, and the copy behind it fits any church.
U-5 | agree | Stock lines like "Teaching that transforms" and the "Lead Pastor" error should become plain, specific defaults that staff can still edit.
U-6 | agree | The floating card covers real content on phones and asks the same question twice on branch pages; an inline strip in flow fixes both.
U-7 | agree | Dead "#" links, "Home" twice, a branch claiming copyright and a 900px phone footer are all real and cheap to fix.
U-8 | agree | An empty navy hero with a purple-red glow wastes the first screen; service time and address, or a real photo, is what a visitor comes for.
U-9 | agree | A blurred translucent header over navy reads lavender and costs frames on low-end Android; plain opaque bar with an underline active state is calmer and more specific.
U-10 | agree | Lavender and violet are not crest colours and cheapen the navy and red; ivory on navy in dark mode keeps the identity.
U-11 | agree | Tracked-caps labels are the most common generated tell and hard for older eyes; keeping red rubrics in sentence case preserves the church-book idea.
U-12 | agree | Five date and time formats across surfaces, US order and dashes, are a real inconsistency for a Zambian audience.
U-13 | agree | Empty picture boxes and broken-image icons for events with no photo are worse than the app's date-led row, which already works.
U-14 | agree | "In Zambia" is miscapitalised on every web page and the login; the church's name must be right.
U-15 | agree | "Branch" is already the word in the URL structure, Find a Branch, the dashboard and request-access, so one word across all surfaces is simplest for members and the staff who help them.
U-16 | disagree | Splitting vocabulary by audience makes staff and members talk past each other and means renaming Find a Branch and the URL language; one word (U-15) is better.
U-17 | agree | Announcing an absent stream with the biggest element on the page is backwards; lead with the latest sermon and show the live panel only when live.
U-18 | agree | An endless pulse is restless on a church page and has no reduced-motion rule; a still dot with the words "Live now" says the same.
U-19 | agree | Two mismatched card styles for two paragraphs is template filler; a reading column suits About.
U-20 | agree | A fixed full-screen grain layer costs scroll performance on low-end phones and adds nothing; the giant quote mark is stock decoration.
U-21 | agree | Measured: dashboard help text is 3.93:1 and web meta 3.98:1, both under AA for the small text staff and members must read.
U-22 | agree | Lift-and-zoom on every card with transition: all and no hover guard leaves cards stuck raised after taps on phones.
U-23 | agree | Blurring large text on every slide change is costly on low-end phones and makes words unreadable for a second.
U-24 | agree | Animating width is layout work and briefly shows a wrong 0% value; scaleX once with a text percentage is correct and accessible.
U-25 | agree | "Message Sent Successfully! Thank You." breaks the owner's rules and the result is not announced to screen readers.
U-26 | agree | Off-screen menus that stay in the tab order with no focus handling are a real accessibility failure on both web and dashboard.
U-27 | agree | The Find a Branch search starts below the fold on phones although finding a church is the site's main task.
U-28 | agree | An unlabeled monitor icon is the only top-right control; a labelled Appearance control matching the app is clearer for older users, though it is a small win.
U-29 | agree | The Hymns page is visibly unfinished, uses em dashes and window.confirm, and asks volunteers for JSON.
U-30 | agree | Raw codes like "bulk_import" and usernames on the first staff screen are unprofessional; the fix is a small mapping plus a test.
U-31 | agree | Colour-only priority dots fail colour-blind staff, and the dashboard already has word chips to reuse.
U-32 | agree | The sticky bar visibly covers the final checkbox and map controls; bottom padding equal to the bar fixes it.
U-33 | agree | Verified in meetings/[id]/page.js: MyAnswer is hidden for organisers while the overview and list ask them to answer, a dead end.
U-34 | agree | Splitting one branch's website across "Branch content" and "Pages" and repeating card grids per branch will not scale past a handful of branches; it is large but the right IA.
U-35 | agree | A 2400px column of five cards with 15 Appoint buttons and half the screen empty is clearly a table.
U-36 | agree | Several filled primaries per view (Hand it in, three Saves) erase the hierarchy staff need to find the next step.
U-37 | agree | Three form layouts, two container widths, two back-link styles and two optional markers are real inconsistencies a shared shell removes.
U-38 | agree | Select-plus-Apply is easy to miss for non-technical staff; auto-submit with a noscript fallback keeps state in the URL.
U-39 | agree | No loading.js anywhere and prefetch off means no feedback on slow connections, which leads to double clicks.
U-40 | agree | Empty states that name the one action fill the screen with a next step instead of a dashed box.
U-41 | agree | Requiring a technical username first while names are optional is backwards and produces "t08admin" everywhere.
U-42 | agree | "Order 0" and a 0 to 999 number field expose a database column to volunteers; move up and down is the familiar pattern.
U-43 | agree | "Tap a group above" with no groups, "Django admin" jargon and the wrong active sidebar item are small, real errors.
U-44 | agree | Overlaps U-31 but goes further by moving the account panel off the overview so the work queue gets the screen.
U-45 | agree | A 4 MB upload on mobile data can take a minute with only "Adding…"; staged text keeps volunteers from re-submitting.
U-46 | agree | The event sheet shows icons alone on their own lines with a dangling dot and an en dash; a two-row facts list is the fix.
U-47 | agree | 10 to 11px tab labels, months and references are too small for older members; rem-based 12 to 13px keeps system scaling.
U-48 | agree | Invented devotional lines in a model's voice under a scriptural greeting sound generated; real verses with references fit a church app.
U-49 | agree | Four boxes repeating the same instruction on an empty screen should be one message.
U-50 | agree | A gyroscope tilt is a tech-demo flourish in a church book, runs a sensor listener, and ignores the in-app reduce motion switch.
U-51 | agree | Long sheet content that cannot be scrolled is a functional bug; dragging from the handle and scrolling the body is the platform norm.
U-52 | agree | The layoutId morph leaves list rows with no title behind the scrim (visible in the screenshots) and stretches between two fonts.
U-53 | agree | A Settings switch that does not do what it says breaks trust, and the fix is mechanical.
U-54 | agree | A 1ms infinite animation flickers for exactly the users who asked for less motion.
U-55 | agree | About 1.4 s of ceremony on every launch on slow phones is costly; keep the crest drawing for the first launch only.
U-56 | agree | Springing hundreds of hymn rows on mount and on every keystroke hurts low-end phones and jitters search results.
U-57 | agree | Older members do not know a grip is a handle and drag is off under reduced motion, so a visible Close button and focus trap are needed.
U-58 | agree | Focus dropping to body when pages open leaves TalkBack users lost; standard focus management fixes it.
U-59 | amend | I accept moving the pull indicator to a motion value with transform only and showing a clear updated or failed result; I do not accept adding the gesture to every tab, since each tab already refreshes and a visible refresh button is easier for older members.
U-60 | agree | A bounce on the most frequent action and a replayed rise on every tab change are playful, not calm.
U-61 | agree | Removing a favourite with no undo loses a saved hymn on a mis-tap; one quiet snackbar also unifies three inconsistent share messages.
U-62 | agree | A disabled button with no visible change during permission prompts invites double taps, and "Tap to remove" turns the main action into its opposite.
U-63 | agree | Preloading lazy chunks at idle and showing the page shell at once stops the missed-tap feeling on slow phones.
U-64 | agree | An armed delete that never disarms can wipe everything on a stray tap minutes later; a sheet with a focused Keep option is safer.
U-65 | agree | In church people are given a hymn number; a numeric field that opens the hymn directly is the single most useful hymn change.
U-66 | agree | Members need to know how old a saved copy is, and one shared message is more consistent.
U-67 | disagree | Horizontal swipe on the month grid risks clashing with Android's back gesture and is low value next to the existing arrows; not worth the motion and test cost.
