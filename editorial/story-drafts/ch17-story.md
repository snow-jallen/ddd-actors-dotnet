<!-- PART 1: before section 17.1 -->
## The story: No reason shown

On the Sunday after the notice my father phoned at six. He had left me with a question the week before, and I answered it first: when it rains she does what she does when it doesn't, slower, with a bag on the clipboard. "She would," he said. Then I told him what I had been saving for him all weekend: it had come on Thursday evening, and nobody had touched a charger. He asked who went out. Nobody went out, I said. The evening duty officer had been in the depot office through the whole of it, with both hands in her jacket pockets. "So somebody was there," he said, and asked when the car had last had its oil changed.

I had expected to be pleased for longer than that. The record of that Thursday was the first one anybody had typed, and Irene's whole reply to it was "Received. Thank you." Janet read it out to us twice. Then, in the first week of March, a letter came. It set the renewal of the depot's agreement for the week after next Thanksgiving, and it said Northgate would decide on the year's record: every notice from then until the renewal, and every record we sent back.

Russ didn't withdraw his quote. He put it in a drawer, Janet told me, and she seemed to know which drawer. He had also done a sum, which she repeated to me on the stairs as if she wished it had been hers. Eleven more of our sites had the depot's problem. That was eleven quotes like the one in his drawer, or it was one agreement. She wanted the eleven added on the day of the renewal.

On the second Monday of March the rest of the depot moved onto the new system. That Wednesday a wind got up before it was light and was still leaning on the building at nine, when Sam asked me to come along to the support desk. I had been waiting for that since Monday. For two days every start at the depot had been ours, and each time my phone lit up I read the name on it before I read anything else.

The ticket was already on the left, where the ones with no answer go. At 07:52 a bus driver at the depot had tapped "Start charging" for connector `OHM-SLC-0042/1`. The app said "Starting…", and two minutes later it said "Could not start". The driver moved to the next connector, which worked, and the bus left late. Along the top Sam had written, in pen: start failed at 0042/1, no reason shown.

A bus had left late in September as well, and that one was my doing. This one was nobody's that we could find, and I caught myself feeling better about that than I had any right to.

Matt was on call. He came over with his laptop and the last inch of a coffee, drank the coffee, turned on request tracing and found the start. Then he looked at it for so long that Sam asked him to read it out.

"Post journeys. Accepted. Four milliseconds."

Sam waited, pen up. Somewhere behind us a window shifted in its frame.

"It took two minutes to fail," Sam said, "and you have four milliseconds of it."

"I have the part where we said we'd try."

Sam wrote that on the ticket and put quotation marks round it.

By half past nine we were in Matt's corner with the server cupboard humming at our backs. Kevin had wheeled his own chair over. Janet stayed on her feet. The trace was up on Matt's screen. One span, `POST /journeys`, `202 Accepted`, 4 ms. Everything that decided whether that bus got its power had happened after that line, in actors, and some of those were on another node. We had logs. We had thousands of lines from three processes, and nothing in any of them to say which lines belonged to this start.

"Go by the clock," I said. "It's two minutes on one connector."

Kevin went on scrolling. "It's two minutes at eight minutes to eight. Every bus on the morning shift is in there. I can find you plenty of starts. I can't find you this one."

"You could if you read them."

"Until when?"

"Lunch."

"And the next one?" He swung his chair round to face me, and I saw that he was enjoying himself. "If you want a job reading logs till lunch, take it. I'd like the thing to tell me."

I would have gone another round. We hadn't argued in front of Janet since before Christmas, and I had missed it.

"Which part took the two minutes?" Janet said.

Kevin turned back to her. "I can recite what should have happened." He did, in one breath and without looking at anything: the token locked, the money held, power asked of the site, the charger told to go. "I can't show you what did."

When my father asked who went out, I had thought he was missing the point. Now I stood behind Kevin's chair with one line to look at, and what I wanted was somebody who had been there.

Janet kept her voice down. She nearly always does, and it is no comfort. "Three days. The whole depot has been on it for three days, and nobody in this corner can tell me why a bus left late. If that had been a notice, there's a record due at Northgate tomorrow, and I sign it." She looked at the screen. "I'd rather not spend thirty-eight weeks hoping they don't ask."

Nobody had anything for that. Down in the street something metal went over in the wind.

"All of it ends in a rule deciding something," Matt said at last. "Put a span inside `Decide`. Then the reason's in the trace."

"And what would a test of one rule have to start?" I said.

He began to tell me, and stopped at the third thing. "All right. Where, then?"

"Around the rules," Kevin said.

"Which file is that?"

"It's a direction. It isn't a file yet."

"Wherever it goes." Janet was already leaving. "The next one of these gets read to me by somebody who has more than one line."

Sam had followed us over and stood through all of it holding the ticket. "What do I tell the driver?"

There were two people left in that corner better placed to say, and both of them looked at me.

"That we don't know."

"Don't know yet," Sam said, writing.

"Don't know."

Sam crossed out a word.

<!-- PART 2: before section 17.7 -->
## The story: Buy it

Matt had wanted the plain thing, a trace field on every command. He gave it up the afternoon I opened Charging's commands and asked him which of Doug's words was "trace parent". He read down the file and said nothing, which is how Matt concedes. What we built instead went round the outside. The trace traveled in an envelope round the message, and the shell opened the envelope once, for every actor, so that by the last full week of March each of them had a span of its own. Then, to be sure of what he had, Matt sent one actor three commands at once and counted the spans named `process`. He got five. He tried it again, and it wasn't always five.

That week I asked Janet for half an hour. I had never asked her for time before. Time with Janet was a thing that happened to you, mostly on the stairs. Nothing had gone wrong, which was why I wanted it. In January she had heard about a thing of mine three days after I did it.

She gave me the half hour in her own office. Kevin and Matt took the two chairs at her desk, and I ran it standing at the end of it, next to the speakerphone, with a page of notes in my hand and Northgate's letter in its plastic sleeve a few inches from my elbow. Outside her window the trees on the street had gone the green they are for about a week. I had asked Rachel to be on the line. One of the two things was her board, and I was tired of meetings about the depot with nobody from the depot in them. The phone was giving us the yard: a reversing alarm, wind across the mouthpiece, and then her voice, saying she had until the next bus.

"Two things almost shipped," I said. "Kevin."

He had it ready. "A journey sets timers. One came back inside a wrapper, and the shell didn't open the wrapper, so the journey did nothing. No error. That's every timer a journey sets, and one of them is the one that gives up on a charger."

"And the second is Rachel's."

"Mine how?" said the phone.

"We put the envelope round stored events as well," Kevin said. "The journal stopped marking them for the read side. Your board would have frozen."

"Showing what?"

"Whatever was true when we shipped."

Rachel said nothing to that. The alarm went on behind her, and an engine under it.

"A test caught each of them," Kevin said. "I didn't. I read both changes and I passed both."

I hadn't asked him to say that part. He said it in the same voice as the rest.

Janet had been writing, and she stopped. "Matt tells me somebody sells this. So why are three of you writing it, and nearly stopping the depot's board to do it? Buy it."

In September I would have said yes before she had put the pen down. I didn't answer her at all. She watched me not answer, and let it go by. I had three names on my page and the same question written beside each. Linda would have asked it differently. I had spent an evening finding out how I would. I started with the top name.

"Matt. You carry the pager. What does each of them cost you?"

"Ours is a few hundred lines. I read them when it pages. Four surprises so far, and I'd budget for a fifth. It has holes. They're written down."

"And theirs?"

"I've read about theirs. I haven't compiled it. I couldn't confirm a price."

"Then I can't approve one," Janet said.

"Rachel. At the board."

"On a morning it works? Nothing, either way." Something heavy went past her. "It costs me the morning you change it."

I wrote that down in her words.

"And Janet. In front of Northgate."

She hadn't expected to be on the page. For a second or two I thought I had gone one name too far, in her office, at her own desk. She squared the pad in front of her before she answered.

"Northgate won't ask who wrote it," she said. "It costs me the day it's switched off. A fault or an unpaid invoice, I don't mind which."

Matt had brought a list: eight questions he wanted answered in writing before anybody bought anything, and three things that would send him back up those stairs to ask for the money. He passed it over the desk, and Janet read it through.

"Keep yours. For now. Put the eight and the three somewhere I can find them."

"ADR 0012," I said. "This afternoon."

I thought that was my half hour, and I had started to fold the page. Janet hadn't finished.

"Kevin. The tests that caught your two. What do they run on?"

"Small actors. Written for the test."

"So nothing that runs at the depot." She turned her pad round and slid it toward me, so that I could read what she had put under my name: one request, real node, as far as the row. "Before anything out there sends one of these envelopes, I want one request followed on a real node, from the request to the row you store." She looked at Kevin, and not unkindly. "I've had it recited."

"And tell me which morning it goes on," Rachel said. The bus was reversing right behind her voice by then. "I'll be at the board."
