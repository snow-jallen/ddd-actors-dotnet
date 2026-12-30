<!-- PART 1: before section 21.1 -->
## The story: Eleven minutes

The first snow of the fall came down into the valley on Monday, and Matt's whiteboard had one new line on it: 11 MINUTES.

That was how long the first rollout of a new build onto the new staging cluster had taken, and two things had gone wrong in it. Every node had reported `1.0.0`, the old ones and the new ones alike, a number nobody had typed, so charge points woke up on the node Matt was about to take away. Then four hundred chargers came back to one gateway in the same second.

It was the third of Janet's four quiet weeks. Matt didn't say so, and neither did I.

He brought both to Tuesday's review, with one slide. "Blue/green. To be safe. A second cluster beside the first, and we move the traffic across."

Kevin's team shipped in the same build, so Kevin was at the table. "On the same journal? That's two live actors for every charge point. Two of the one thing we only ever want one of."

Matt looked at his slide a little longer and closed the laptop on it.

Janet had Irene's draft terms for the renewal, which was two weeks off. "One of these is new. Every record we send them names the release that made the decision." She turned a page. "We have a year of records, Rachel's handwriting first. Which build made the last one?"

"Whichever Tuesday's was running," Matt said.

"I can't send them a Tuesday. Tomorrow's build has a number."

She was looking at me. A number is one line in a file, and Matt could have typed one before he went home. I knew what I would have said a year earlier, and how fast. I wrote "number" on my pad and underlined it, and that got me out of the room without having said anything.

By seven that evening it was dark and still snowing, and the Sessions whiteboard had had `1.0.0` on it for about a minute. I had written it there myself, large, and stood back to see how it looked. Kevin had sat down at his old desk by the window without appearing to think about it.

"It isn't 1.0.0." Matt hadn't sat down. "This build is the first to write a phase count into `SessionStarted`. We keep that for good. Anywhere I've worked, that's 2.0.0."

"It's a field with a default," Kevin said. "Old rows read. New rows read."

The Gateway developer, whose team sends Charging its commands, had a different worry. "Do I have to upgrade `Ohmline.Charging.Contracts`?"

"We haven't touched a command."

"Does the number say that?"

Nicole was in the doorway with her coat on. "Did somebody say 2? I can't make the old driver app's builds in the stores update. Are they 'old' now?"

"Nothing changes for the app."

"A 2 doesn't say that either." She took her coat off.

Three people were asking one number three different things. I erased it and wrote up the three questions, with a name beside each, and for two hours we went round them. At nine Matt asked what he should type in the morning, and got three answers.

"Which of you is telling Janet?"

It was me, though not until noon on Wednesday. By then each of the three questions had a number of its own to ask, and I had read Kevin and Matt the subjects of the last forty commits, aloud, which none of us enjoyed.

I practiced the first word on the stairs. Janet's door was open, so there was no time to practice the second.

"No. There's no number today."

She put her pen down.

"Nobody types it. It comes from what each commit says it changed, and I've read the last forty. One of them says 'Tuesday'. Kevin has one that says 'Tidy', and it took him four minutes to find out what he tidied. Three in a row say 'wip'. Those are mine."

"And those don't count."

"None of them says what it changed. So what's running now we call 0.9.0, and then the next one can be 1.0.0 and mean it. That goes out on Tuesday at ten. Matt chose the hour."

She picked the pen up again, wrote on her legal pad, and turned the pad round so that I could read it. "Tue 10:00".

"Thank you," she said.

I stood there a little longer in case there was more. She went back to what she had been reading. That was all of it, and I had allowed twenty minutes.

We spent the afternoon on the form those messages would take from now on, and most of the afternoon on one word. Matt wanted "breaking" to cover anything that might page him. Kevin held it to one thing: a release that cannot roll over the one before.

"So what's running now is 0.9.0," Matt said to him, when that was settled. "It was never 0.9.0."

"It was never anything. Now it's 0.9.0."

On Friday Janet brought down a slide for the board. It had three boxes on it: a number, what changed, what was checked. She put it on my desk and turned to Kevin, who had hardly been upstairs all week.

"How many tests?"

Kevin opened his mouth. I watched him go looking for the number.

"I'd have to look."

"Then look," Janet said, and sat down to wait.

<!-- PART 2: before section 21.6 -->
## The story: No release this week

One week that fall belongs more to Matt and Doug than it does to me, and I am telling it out of its turn.

Two sheets of paper were taped to the server cupboard in Matt's corner. One named three machines. The other was blank, and was for the pods that would replace them.

"I want the pods to keep names," Matt said. "Today every node joins by the first one's address, and a rollout replaces every pod."

"Call them anything you like," I said. "The morning you bring up a new cluster there are three new pods and no first one. Who told them who the others are?"

He looked at the blank sheet for some time. He didn't write on it. I enjoyed having asked.

Nicole came round the cupboard then, with Amy behind her and Amy's laptop open on her forearm. Whatever they had come for, Doug was ahead of them. He had been waiting, on his feet, as he waits for everything.

"Replaces every pod," he said. "And when it gets to a gateway?"

When a gateway is replaced, every charger on it is cut off together, and four hundred of them come back to the next gateway in the same second.

"That's what a charger does. Cut it off and it comes straight back. It's the one thing every make gets right."

"So the gateway lets them go in batches," Kevin said, with his pencil out.

"I can do that." Matt had the figures. "Twenty-five at a time, over eight seconds."

"And each twenty-five is back a second later. You've made one bad second into eight middling ones." Doug let that stand a moment. "Close each connection with a reason, and put a number of seconds in the reason. A different number for each charger."

Kevin wrote it down and said no more about batches. I enjoyed that as well. It was a good afternoon to have nothing of my own on the table.

Amy had stood through all of it without lowering the laptop. The delivery firm's dispatcher had been on the phone to Nicole. His vans reach the public bays at five, he said, and find them full of cars that finished charging an hour ago.

"I have the same sites." A handful of rows on Amy's spreadsheet were highlighted. "They are full by five. Cars finish, and they sit. I want the idle fee to start after half its fifteen minutes at those sites. As a trial. This week, if I can."

"There's no release this week," Matt said, to the blank sheet.

"I am not asking for a release. I am asking for a switch."

A switch is an `if`. "It can be on staging tomorrow," I said, and I had the file open and the `if` typed, in the place where the idle fee is worked out, before I got to the end of the sentence.

Then I stopped typing, because the fee is worked out in a second place as well: where a session reads its own events back. The `if` would have done what Amy wanted for as long as the switch stayed on, and I could have left it. Nicole, who has heard me say tomorrow more often than anyone alive, was watching my hands.

"Say you switch it off in a month. One of this week's sessions gets read back. The `if` asks the switch, the switch says off, and that session is given the full fifteen minutes, which it never had."

"So I would be reporting on something the system had stopped believing." Amy considered her highlighted rows. "I do that with forecasts. I would rather not do it with receipts."

I deleted the `if`. "You can have a switch. It can't go there. What the switch said on the day a session started has to stay with that session, and I don't know yet what that costs."

"This week?" Doug asked.

"I said tomorrow a minute ago, and I'm taking it back. I'm not going to name a day and hope."

Doug nodded. I hadn't known he was listening.

Nicole had her notebook out. She opened the cover, looked inside it, and closed it again. "Nothing to write down," she said, to nobody in particular.

The Monday after, AssetTrack corrected the last of Doug's sixteen rejected rows. He read their message out to us without expression.

"AssetTrack thanks Ohmlne for its patience." He spelled it. "O, h, m, l, n, e."

"Are you going to tell them?"

"No. They'd open a ticket, and I'd have a row again."

Behind him the second sheet was still taped to the server cupboard, with nothing written on it. I had no day yet to give Amy.

<!-- PART 3: before section 21.9 -->
## The story: Release day

Ten o'clock on Tuesday was Matt's choice, and he chose it for what it isn't. It isn't 07:40, when the night shift comes back to the depot.

Since Sunday night the same code had been running on pods, rebuilt and called 0.9.0. His corner was full. Amy had the chair, Janet and Kevin stood behind her, and Doug stood at the end of the desk, where he could see the door. I stood at the back, against the server cupboard. It was my code, and it was his morning.

He had a printed runbook and a pencil. The runbook gave five reasons to stop, and I could read two of them from where I stood: a new pod not ready after three minutes, and chargers not back on a gateway within two. A third was an error reading any message that 0.9.0 already had. I didn't need to read that one.

"Anybody here can say stop. Only I say go."

The release carried a change of Amy's. A tariff's idle fee could now name a cap. Her capped tariff was drafted, and her hand was resting beside the key.

"Wait. Not while there's a 0.9.0 node left. It would charge your fee without the cap." He wrote that check in at the bottom of the page, below the five.

At ten his list said `0.9.0` three times and `1.0.0` once. Then it said each of them twice. Nobody spoke. An old gateway let go of its chargers in batches, and I could see Doug's lips move as they came back. Janet stood with her arms folded and watched Matt, since the screen told her nothing and he did. I had nothing to do with my hands, and I let them have nothing.

When every row said `1.0.0`, the pencil had touched none of the five. He checked off the line he had written in that morning, and nodded to Amy. "Now."

She published. Her example charge had come to USD 16.59 for as long as I had known it. It came to USD 15.09.

Janet's phone buzzed. She had told the fleet manager that the buses wouldn't notice, and she read the message out: the fleet manager, asking whether we were still going ahead this morning.

"We went," Matt said.

There was one more line on the runbook, lower down, in Doug's handwriting. Unplug the prototype.

"That isn't a release step."

"It's been waiting a year to be anybody's step. Yours get done." Doug already had his keys in his hand. "Kevin. Do you want to do it?"

Kevin, who was down from Energy for the morning, gave the question real thought. "I labeled it. I think that was my share."

So Doug drove out to the depot by himself, and the rest I have from his phone call, which Kevin took on the speaker at Matt's desk. The mini PC was on its shelf in the electrical room, Doug said, with TEMPORARY on tape across its case.

"It's off."

"And?"

"And nothing. A small fan stopped. The room's still humming. I gave it a minute."

"It must have been doing something."

"Not for anybody who's called me." He said he was leaving the tape on.

On Wednesday afternoon I drove east, three hours in the hatchback on the two-lane highway, with snow on the pass. The laptop stayed in Salt Lake, on the kitchen table. My mother had the porch light on when I pulled in, at four in the afternoon. I had missed the last Thanksgiving in that house. Nobody brought it up. She gave me a second helping that night without asking, and I took that to be all she had to say about it.

My father had been up since five, as he was for thirty years of mornings. By twenty to eight on Thanksgiving the sun was barely over the roofs, and he and I were at the sink with a ten-pound bag of potatoes between us and his coffee cup on the drainboard. My mother was at the stove, doing something to the bird that she didn't want help with.

"Who's got the depot today."

"Nobody. Rachel's on leave, she's at her sister's. The office is locked until Monday."

He took the eyes out of a potato with the point of the peeler. "Nobody went in."

"There's nobody to go."

He didn't like that, and he didn't say so. For thirty years, when a board somewhere said a line was dead, a man drove out and looked at it, and often enough he was the man. He peeled the next potato closer than it needed, and the one after it.

"Those need to go in water," my mother said, without turning round.

I stood beside him and let him not like it. I had nothing to show him in any case. It was a holiday morning, and my phone was in my coat, in the hall.

I know now that at 07:40 a notice from Northgate and a request to start a charge reached the depot in the same second. The Sessions room was empty. The boxed corner of the whiteboard said DO NOT ERASE, and Linda's roll of brown paper stood against the wall. Nobody at Ohmline saw either one arrive.

He handed me another potato.

<!-- PART 4: before section 21.10 -->
## The story: Twelve weeks

Paula opened Monday's operations call at nine, with an invoice.

"Northgate's, for the depot. There is a credit on it. In our favor." For a moment the only sound on the line was the paper roll of her calculator. "I chase debts. I have no column for this."

"Make one," Janet said.

Matt was next. He wanted the Akka.NET upgrade to go in. "It's three lines. Every test is green with them."

"Necessary, not sufficient," Kevin said. "And on a branch."

"On a branch."

Then Janet. "I have a record in my inbox for Thursday. A notice at the depot, at 07:40, with the building locked. It says what was asked and what was decided, to the second, and that the decision was made by release 1.0.0. I've read it three times looking for the part where somebody does something. Nobody does."

At 07:40 on Thursday I had been standing at my mother's sink with a peeler in my hand.

"A start came in with it." Kevin had the journal open. "Same second."

Nobody on the call said what that had done in September. I had pictured it happening again a good many ways, over the year, and in every one of them I was in the room. Paula went on to her second item.

That evening I phoned my father.

"It's Monday."

I told him a notice had come on Thursday, while he and I were doing the potatoes, and that nobody went out. He was quiet for a while, and I let him be.

"And the woman."

"At her sister's."

"Good."

It snowed on Tuesday. Northgate's letter lay flat on Janet's desk, and Irene had brought it herself, because the eleven sites needed Janet's signature in front of her. She sat with her notebook shut on her knee. Rachel, back from leave, had the chair by the window. Russ was by the door with his quote, which was one sheet of paper folded lengthwise.

"The depot is renewed," Janet said, for Rachel, who had come in last. "And the eleven are added. Eleven more connections sized for four that may run ten."

I had waited more than a year for that sentence. When it came it was said to somebody else, as a courtesy, between a letter and a record. I had hold of both arms of my chair. I let go of them.

Thursday's record lay beside the letter, unsigned. Janet passed it across the desk. "Before I sign it. Is there anything you'd add?"

Rachel put her glasses on and read it with a finger under the times. "Who went out to the yard?"

"Nobody. There was nobody to send."

She read the times again. "It has them to the second. Mine never did." She handed it back. "No, nothing."

Janet signed it. Then she turned to the last page of the letter and signed for the eleven, and Irene watched the pen all the way along.

Irene said three things before she left. The first was to Rachel. "I read every one of the handwritten ones."

Rachel took her glasses off and let them hang. I don't think it had occurred to her that anybody did.

The second was to Janet. "The eleven will be reviewed one at a time. I would begin with the one you are least sure of." Janet didn't say which one that was, and I don't know.

Then she stood. "Thank you. That's what I needed."

Russ unfolded the quote far enough to look at the top of it. "Do you want this filed under the depot, or under the eleven?"

"Either. As long as you can find it."

He folded it again. On his way out he stopped beside my chair. "I priced eleven of those."

I said thank you, in case it was a compliment.

When I got back to the Sessions room Kevin was there, standing at the box with a cloth in his hand. The cleaners had gone round that corner every Friday for more than a year. Facilities had once cut a new whiteboard to fit it.

"It says do not erase."

"I know. I wrote that."

He took the count first, the whole column, from the top. The 1 went, and the 5, and the 14. It had taken a winter to write, and it came off in two passes.

"That zero was mine," I said, watching it go.

"The next one's mine."

Then the line about a restart that forgets, which had been up there longer than any of the numbers. Then his own three words along the top, and the four sides. He stopped at the sentence, the site never draws more than it is allowed, and at its owner, `SitePowerBudget`, and folded the cloth. What was left was a sentence in Linda's writing and, after "Owner:", a name in mine.

Janet had come down behind us. She looked at the corner, and then at me.

"Emily. Tony's roaming hub needs somebody for the start of it. I'm lending you to them, for twelve weeks. It's a number I know how to ask for." She waited a moment. "Can you have it in twelve weeks?"

She had asked me that once before in that room, about a different twelve weeks, and it hadn't taken me a second. Kevin had stopped folding.

I went and picked up Linda's roll of brown paper from where it stood against the wall. It was lighter than it looked.

"Who at the hub decides when a session has ended?"

Janet started to answer, and found that she couldn't. "Tony will know who to ask."

"Then I'll start with Tony."

"You'll want a long wall," Kevin said.

I went out with the roll of paper under my arm.
