<!-- PART 1: before section 15.1 -->
## The story: Fifty dollars pending

Plugging a car in badly turns out to be hard. On Thursday, before lunch, Sam stood at connector `OHM-SLC-0107/2` in `slc-west-garage` with the pool car's charging cable and tried, and three times running the plug seated itself with a click that carried across the bay. Sam has talked too many callers through it to get it wrong on purpose.

We had driven out in the pool car, the three of us, with Sam in the back reading the ticket and nobody touching the radio. The thaw had tracked mud into the garage as far as the first pillar. Kevin had his laptop open on the car's roof. The last time he and I had stood in this garage it had been on the roof of Doug's, and the two of us had been speaking.

On the fourth try Sam was reading the ticket again, and the plug stopped short.

"That's how she did it," Sam said. "She wasn't trying."

The ticket said that at 07:52 a driver here had tapped "Start charging". The west garage was still on the old system, and the old system said yes to her three times over. It locked her card's token to the new session. It held USD 50.00 on the card. It allocated her 22 kW. Then nothing happened, because the cable wasn't seated and no energy went anywhere. She gave it five minutes and drove to another garage, where the charger refused her card, because its token was still locked to a session that had never begun. Back here 22 kW sat on an idle connector while a delivery van's request waited. And her bank showed USD 50.00 pending.

I thought about her at the second garage, being refused, with a card that was perfectly good.

Kevin had given all three back by hand first thing that morning. Now Sam had done it to us again, and Kevin gave them back again, without comment.

"So which part do I say broke?" Sam asked.

"None of it." He turned the laptop so that we could see. He had written her morning as a test against the new code, ours, and it was green. "Every rule is kept. It ends with the same three things stranded."

I stood in the cold and looked at it. It was green, and it was the bad news.

"Each piece has an owner," I said. "The whole charge doesn't. Somebody taps, and from there to the end of it, with a deadline, and a way back if it never gets going, that belongs to nobody." Our own glossary has a name for it, the charging journey. Nothing in the code is called that.

Kevin started the first step there on the car roof, as he has written handlers for six years: tell the token to lock, then record that the journey has begun.

"What does a restart find between those two lines?" I asked.

He stopped typing. The lock has gone out. The node comes back to a journal with no journey in it, and somewhere there is a card locked for a journey that nothing has ever heard of.

Sam held up the ticket. "I have one of these."

He didn't tell me why it had worked for six years. He swapped the two lines. "Emily. Save, then send. Now a restart finds a journey waiting for a lock, and asks again. So it can ask twice, and the next step asks a bank for fifty dollars."

Sam was still looking at the ticket. "What do I tell her?"

"That her card works, and the fifty dollars will drop off," I said.

"When?"

Nobody in the garage knew.

"I'll tell her it's pending. She knows that. It's why she called."

On Monday the first line on Paula's list was USD 19.60, and by five past nine nobody on the operations call could say where it was. It was a capture, on Saturday night at the depot's public bays, against a hold of USD 50.00. TallyPay had been asked, and the request had timed out.

"Did we take it?" Paula said.

Kevin had the old system's log open. "We sent it. Nothing came back."

"That's what we did. I asked whether we took it." I could hear her calculator running under the words. "I said this in October, slowly. A capture that is asked for twice must never take the money twice."

"I wrote it down."

"I watched you write it down."

The rest of the call was hers. Four attempts, she said, with a longer pause each time. After four it is a debt, with an amount and a name on it, and debts are hers. Thursday's cable got a deadline as well, and the number was Doug's: two minutes.

On Tuesday we carried the laptop up to her desk. A line of TallyPay's statement was circled in pencil, and the calculator's paper roll had curled over the edge of the desk and down toward the floor.

"We took it. Once. I phoned them."

She didn't look pleased about it, or relieved. She looked like somebody whose column had added up, which I suppose it had.

Kevin showed her one capture fail and the pause begin. To see the debt she would have to sit through three pauses, he said. He could move the clock on instead, once he was sure the timer had been set before he moved it, and he wasn't sure yet.

Paula circled the next line down. "Come back when you know the timer is set. I want to watch the fourth one fail."

<!-- PART 2: before section 15.8 -->
## The story: Three hundred buses

By Wednesday the column of small numbers in the box ended in 9, and I had been at the whiteboard since eight with a green marker, frightening myself.

It was raining, as it had been since Monday, and the rain ran down the window by Kevin's desk. I had the room to myself. The only sounds in it were the rain and the marker.

Janet had done the sum two weeks before, aloud, on the day of the second zero: ten more days would end on the Wednesday before Northgate's week. This was the Wednesday. If the yard and the pilot agreed today it would be ten, on the last day it could be. Rachel's line would come through after her shift, at two or a little after, and there was nothing I could do to it before then. I had come in early so as to do nothing to it, and had found something else to be afraid of.

Under the box was a drawing I couldn't finish. Beside it was the arithmetic that had made me start. Our depot gets forty buses back at shift change. I had imagined one far bigger: 300 buses at shift change and one budget. Every request goes through that budget's mailbox, and each is weighed against every request still open, so one and two and three and on up to 300 comes to 45,150 requests examined. Next week Northgate would send the notice that decided the probation, on a day they wouldn't name. If it came at shift change it would stand in that queue behind the buses. I could see it standing there, as plainly as I could see the board, and I could see Irene's pencil.

So I had drawn the cure, to have in place before anything switched: the budget split in two, one box for each feeder. And the drawing stopped where it met the sentence. The site never draws more than it is allowed. Owner, `SitePowerBudget`, one per site. Two budgets meant a sum between them, and I couldn't say who would own the sum.

I looked at that for some time. Linda's roll of paper was back in its corner. Then I took out my phone and found her number.

She would be in somebody else's building by now, with a new roll of paper, asking somebody else for one sentence. I knew what she would ask me. I could have written it on the board for her. What I wanted was to hear it asked, in that voice, by somebody who would then sit with her hands in her lap while I worked out the answer, because for twelve weeks that had been how I found out what I thought.

But she would ask how it was going first, because people do. I would have to tell her. And then I would hear how the twelve weeks she had spent with us sounded from the outside.

I pressed the number anyway. I ended the call before it connected, and put the phone face down on my desk, and stood there with my hand on it as if it might get up.

"Emily."

Kevin was in the doorway. He had seen the drawing. I don't think he had seen the phone.

"The three-hundred-bus test proves the numbers fit," he said. "It has no opinion about how long that took."

So I asked it myself. It came out in my voice, which is smaller than hers. "Who told us it was slow?"

He read the board again, the arithmetic and both boxes. "You did. In green."

"Has anyone measured it? What would we have to measure?"

He put his bag down and took the black marker. Well outside the box he wrote four things to time, one under another, and then put a cross by the first. "That one I can't do. How long a command stood in a mailbox isn't written anywhere we look."

"Then the budget stays whole until somebody has a number."

"That's cheap."

"It's free. That's what worries me."

I wrote "not measured" across both my boxes, in green, and left them where they were. A morning's drawing, and what it came to was two words and a cross. I felt better than I had at eight, and I was annoyed to.

At noon he ate his sandwich at his desk and I ate at mine, and the rain went on. I didn't draw anything else. I watched the clock in the corner of my screen get to one, and to half past, and thought about Rachel coming in off the yard and hanging up her jacket and reading down a list.

A little after two Rachel's line came through. Kevin read it twice. Then he went to the box and wrote 10 under the 9.

We stood and looked at it. I had wanted that number since December. I had lost it once myself and watched him lose it once, and now it was on the wall in his small figures and I believed it less than I had believed either zero. Each zero had arrived with a reason. This had a drawing next to it marked "not measured".

He was a foot away, capping the pen. He had given the middle of his day to something I was afraid of and had never once called it foolish. It was the nearest we had stood since the first Monday of January. I thought, tell him now. Tell him why. I had gotten as far as his name.

Janet's coat came through the door with Janet in it.

"Ten," she said.

"On the cluster. Three nodes, ten working days." He couldn't leave it there. "And 1,905 tests."

"I'll take the ten." She photographed the box.

I waited for "so we switch". She read the rest of the whiteboard instead, his black lines and my green ones.

"What would take it back to zero?"

"A day when Rachel says it decided wrong," Kevin said. "A charger missing from the board."

"I've paid for those. What haven't you looked at?"

I pointed at the four lines. "Three hundred buses and a notice arriving together. We have never timed it. I spent the morning fixing it anyway."

"Would the fix have taken it back to zero?"

"It would have changed the thing we counted," Kevin said. "I wouldn't have carried the ten across."

"What else?"

"The journey," I said. "It has only ever talked to a payment side and a charger that we wrote ourselves."

She did up her coat. "Then that's the list I want. Don't tell me when. Tell me what takes it to zero."

Kevin started it under his four lines, and turned the marker on its edge to write smaller.
