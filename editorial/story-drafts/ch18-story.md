<!-- PART 1: before section 18.1 -->
## The story: Tripled

The last Monday of March I have from the back of the west garage's move sheet, which Doug kept, and from Doug, who tells a thing once and in order. I was twenty minutes away, at my desk.

Doug had the depot office to himself. Rachel was out among the buses, every bus on the morning shift was plugged in, and the move sheet lay in front of him unsigned. The garage was to leave the old system the following week. The sheet was ours, one page for each site, with a line at the bottom for Doug's name. I had put the line there myself. I thought of it as a courtesy.

At 07:41 the depot's PostgreSQL failed over, and for ninety seconds the journal could not write. Doug knew none of that. What Doug got was a driver in the doorway.

"It won't start."

Doug looked up at the clock. "07:41," he said. "A minute late." Then he phoned Matt.

Nothing had paged Matt, so Matt had to go and look. He found three nodes, each answering `/health` with `Healthy`. Each was a member of the cluster, and that was all the check asked. So every "start charging" went on being sent to all three, and timed out there.

By 08:15 Doug had turned the sheet over and written three questions on the back, and he had Matt, Kevin and Janet on the speaker to hear them. How many drivers waited more than a minute for energy? Which refusals went up, and for what reason? Is any site at its power limit now?

Matt could show him any one driver's trace. He could not give him a count.

"Then I'm not signing," Doug said. "Answer me those three for the depot, and I'll sign for the garage."

Janet said the garage was in a plan.

"I've been in two plans. Neither of them asked me anything. This one asked, on a form, so I'm answering."

She asked what would get him answers soonest, and he said the charge point's id on every counter. Matt said no. Every id was one more thing stored for us and billed for, at three hundred sites, and he couldn't give her a figure. Janet had a cost with no figure on it and a garage to move. She gave Doug the ids.

I heard all this before ten, from Kevin and then from Janet, and I spent the rest of the morning composing things to say to Doug. Some of them were good. One had the word "courtesy" in it. Kevin's view, which I had not asked for, was that in two rewrites nobody had ever handed Doug anything he could refuse on, and that I ought to be pleased. I was not yet pleased. After lunch I got hold of the three questions and tried to answer them myself, for the depot, from my own desk, with everything we had built since September open in front of me. I began with the first because it looked the easiest. I could open one driver's trace and say how long that driver had waited. To say how many had waited more than a minute I would have had to open every trace from that morning and keep a tally, and I had actually found a pencil before I saw what I was doing. The other two were no better. I couldn't answer one.

So the garage stayed on the old system, and Matt put the ids on, and for four weeks I didn't look at the date on my own plan.

On the last Monday of April the trees along our street were in blossom, and somebody had propped the stairwell door open. From Matt's corner we heard two people coming down from the floor above, and one of them was in no hurry.

Janet came in first, with a printed invoice. Russ had initialed it at the top. I had never seen him on our floor before. He came no further into the corner than he needed to and stopped a pace behind Janet's shoulder, like a man who has come to watch something be read.

"The metrics bill," Janet said. "It's three times last month's."

She laid it on Matt's desk. I looked at the initials and thought about the drawer upstairs with the quote in it. A bill that triples is the kind of thing that gets a drawer opened.

Doug was there already. He had been in that corner most Mondays since he got his ids, reading whatever Matt would show him. He didn't wait to be asked.

"I can tell you how many commands `OHM-SLC-0042` took last Tuesday. It wasn't one of my questions."

"'Every counter' took in the sessions' counters," Matt said. "A session has a new id each time somebody charges."

"So it goes up when I install a charger."

"It goes up when a bus plugs in."

Doug held out his hand. Janet gave him the invoice, and he read it the way he reads anything, from the top to the bottom, and the bottom of an invoice is an address. Five of us stood and waited while Doug read the address.

I thought he would defend them. He had asked for those ids in front of Janet, over Matt's no, and he had lived with them for four weeks.

"Take them off," he said. "I asked for the wrong thing. You gave it to me, and I still can't say how many drivers waited." He held the page out past Janet, to Russ. "The garage stays where it is."

"Thank you," Russ said. He said it to Doug. Then he folded the invoice once, lengthwise, put it in his inside pocket and went back up the stairs.

I had been braced for him to turn to me. He remembers what I said the last time better than I do. He hadn't looked at me at all, and I minded that too.

Janet stayed where she was. "You told me no," she said to Matt.

Matt nodded. He made nothing of it. I would have found that difficult.

"So what do I count by?" Doug said.

Matt took a moment over it. "Something with a list that ends."

"The refusals end," Kevin said. "Every reason we can refuse a charge has a name in the code. `ReservedForAnotherToken`. `ConnectorUnavailable`."

Doug tried them over, slowly. "Reserved for another token. Connector unavailable." He sounded faintly put out. "I say those. With spaces."

"How many are there?" Matt asked.

Kevin could have guessed. I could have, and I would have. He picked up his pencil and went to count them.

<!-- PART 2: before section 18.7 -->
## The story: Who gets woken

There was still a ticket on the left of Sam's desk from the Monday of the failover. Under the driver's words Sam had written the answer she was given, "system healthy at the time", and she had phoned again. By May the nodes answered two questions where they had answered one. And I had given Sam a sentence to read to her: for a minute and a half we went on sending her start to machines that could not record it.

That left Doug's three. For the first of them I booked an hour, in the first week of May, in the only room that was free. It has a wall of glass onto the corridor and no whiteboard, so I wrote on the glass. The six of us could read it. Anybody going past in the corridor got it in mirror writing, and for the whole hour people slowed down out there and tilted their heads.

Nobody had asked me to run it. I had sent the invitation, so when they were all in and looking at me, I stood up.

I put Doug's first question across the top: how many drivers waited more than a minute for energy. The marker squeaked, and my handwriting, which is poor on a whiteboard, turned out to be worse on a window. The sun was on the corridor side at that hour, and it laid a faint copy of the question across the table. Doug stood beneath his own words.

"I want a page for that. Each time one does, Matt's pager goes."

"Then by Thursday I'll have stopped reading them," Matt said.

They both turned to me to settle it. I drew a line down the glass instead. "Before anybody gets woken. What counts? Say the charger never answers."

"Bad," Doug said. "That's ours."

"Say her card is declined when we ask for the hold."

"That is not a failure." Paula had brought her numbered list, although nothing on the glass was on it. "Her bank said no and we stopped, as we should. Wake Matt for that and you have woken him because the system worked."

"A refused token's the same," Kevin said.

So the glass got three columns. Good was energy inside sixty seconds. Bad was later, or never, for a reason that was ours. A declined hold or a refused token went in the third column and counted on neither side.

"Out of a hundred that should have worked," I said, "how many are allowed to be slow?"

"None," Doug said.

"Has there ever been a morning with none?"

He started to answer, and stopped. Out in the corridor a man from Finance had stopped to read the columns backward. "I don't know. That's my first question."

Matt had been doing a sum. "One. Ninety-nine in a hundred inside sixty seconds, over twenty-eight days. If that allowance is going fast, the pager goes. If it's going slowly, it's a ticket when I get in."

"And the driver who waits ninety seconds on a quiet morning?"

"Is counted. And I sleep."

Doug studied the glass. "The last time I asked for every one of something," he said, "it arrived with an invoice. Fine. Not every one."

"I can page Matt on that number," Kevin said.

"I can say it to the board," Janet said.

They looked at each other with some surprise. Since September I had not once heard the two of them want the same number.

The hour ran out there. I stayed behind to clean the glass. Marker comes off a window slowly, and in streaks, and I was halfway down the stairs before it came to me that I had run a room of six for an hour and not once wondered what Linda would have asked.

On Thursday Matt broke staging on purpose, so that no charge there could reach energy, and laid his pager face up on the desk in his corner. Kevin ate his sandwich and watched it. I watched Kevin, since the pager wasn't doing anything. Matt gave it as long as the alert should have needed, and then as long again, and none of us spoke in the second half. The pager lay there like something with a clear conscience. He picked it up, checked that it was switched on, and went to find out why.

"If some of them were failing, it would have fetched me," he told Kevin when he came back. "All of them are failing, and it has nothing to say."

"There are 2,206 tests in that build, and not one of them was going to find this." Kevin sounded close to pleased about it. "You found it with a pager and a chair."

By Friday the rule had changed by one clause. Matt broke staging again, and the pager went before he had sat down. Then Doug asked his three questions, about the depot, for that Friday morning. He asked them from memory and in order. How many drivers had waited more than a minute. Which refusals had gone up. Whether any site was at its limit now. Matt answered each of them from one screen, and didn't have to go and look. Doug read the screen to the bottom anyway.

Then he took the move sheet out of his shirt pocket. It had been folded in four since March and it opened reluctantly. He looked at the back first, at his own three questions, and I stood there not breathing much. Nobody had told me he was bringing it. He turned it face up on Matt's desk, crossed out the date, wrote "Monday the tenth" above it, and signed on my line.

"Five weeks," Janet said.

"And three answers." Doug capped his pen. "Break it again before the garage moves, Matt. I'd like to hear it go twice."

"Break it some other way," Kevin said. "That was the one way we tried."

Matt booked the room with the glass wall.
