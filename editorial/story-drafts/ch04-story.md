<!-- PART 1: before section 4.1 -->
## The story: Monday, 09:00

Paula runs the Monday operations call from a numbered list. On the first Monday of October, item one was a single sentence.

"A transaction failed at the west garage on Friday night."

Linda had asked Paula whether she could listen, and Paula had said she could. So Linda had the chair by the door of the Sessions room, and the phone sat on speaker in the middle of my desk.

Kevin went into the logs after a database transaction that had rolled back. He didn't find one. Doug, at his own desk in charging operations, went after the charger, and came back with a clean `StopTransaction` from connector `OHM-SLC-0107/2` at 19:15.

"It's on my list," Paula said.

That went on for forty minutes. Kevin widened his search to the whole weekend. Doug read us the charger's Friday evening, one message at a time. I pulled the logs from the app's API, which nobody had asked for, because it was something to pull. We were three people who are good at our jobs, each sure that something had failed, each proving in turn that it hadn't. Every few minutes Paula told us, without any heat, that it was on her list.

At 09:40 I asked her what the list said, word for word. I asked because I had run out of places to look.

She read it out. A car had finished charging at 18:40 and stayed plugged in. The idle fee had taken the price to USD 45.79, against a hold of USD 40.00. TallyPay declined the larger capture. Ohmline took the 40.00, and the driver owes USD 5.79.

"So nothing failed," Kevin said.

"A payment failed. That is a transaction."

"Not in my database."

"Not on my charger," Doug said.

I wrote "transaction" at the top of a page and three meanings under it: a payment, a database commit, and a charger's word for one car's charge. When I looked up, Linda had her hands in her lap and was regarding the phone with real affection.

On Wednesday we tried it her way, out at the depot. The canyons had started to turn, and from the street where I parked you could see a streak of yellow up one of them. I came ready. I had two pages headed "Requirements", numbered, which I had written at my kitchen table the night before and thought well of, and I put them on the desk in the depot office where Doug couldn't miss them.

Linda turned them face down. She did it lightly, with two fingers. Doug watched her do it.

"The last driver you watched," she said to him. "What did he do first?"

He plugged in, Doug said. Connector `OHM-SLC-0042/1`.

"And then?"

That was the whole of it. And then, and then. She had a length of brown paper off her roll taped along the wall beside the kettle, and whatever he told her she drew as an arrow with a number on it. This was the man who had said in September that two rewrites had gone past without asking him anything. He stood with his back against the door frame and talked for twenty minutes, and she never had to ask him for anything twice. A hold of USD 40.00 on the driver's card. Then 50 kW asked of the site, and 38 given. At the fifteenth arrow, a receipt for USD 16.59.

I minded about my two pages for the first five arrows or so. After that I was counting. Four of the fifteen left the box marked "Ohmline" and came straight back into it, and next to the box Linda wrote that Ohmline might not be one thing.

Rachel told the second one, with the fleet manager in the chair beside her: 40 kW to give back, and buses on charge. Kevin was keeping the notes by then, and he wrote that Northgate Grid curtails the depot. Rachel read it over his arm.

"They don't. They ask. We apply it. And the buses are served first."

Kevin crossed out a verb. He wrote the old curtailment handler himself, and in all the time it had run nobody had told him who was doing the curtailing.

Paula had driven out with Friday night on a printout, and she told it in the order it was printed. Then she put the printout down. "I chase debts. I don't chase errors. And a capture asked for twice must never take the money twice."

Nobody had asked for one twice. Kevin wrote it down anyway.

He looked along the three drawings. "Three people, one path each. Nobody from pricing. How do we know we've heard everything?"

"You don't," Linda said. "Who else should have been here?"

Her list, when she had finished it, came to eight people, for four hours, in the drivers' training room upstairs, which has one long wall. She got Janet on the depot's desk phone and put her on the speaker.

"Half a day of eight people," Janet said. "What do I get?"

"A list of what nobody has decided. In the order your people want it decided."

Janet was quiet while she priced that. "You have the room. And a date?"

"Not from this."

<!-- PART 2: before section 4.2 -->
## The story: The wall

The drivers' training room is over the depot office. It has stacking chairs, one long blank wall, and a window that looks down on the yard. On Thursday morning Linda ran brown paper off her roll from one end of that wall to the other, and I came along behind her with the tape.

There were eight of us. Everybody got a pad of orange stickies and a marker out of the bag I had carried up, and Linda asked for things that had happened at Ohmline, one to a sticky, with no talking. I had expected to hate it. But it is hard to stand next to Doug while he prints CAR PLUGGED IN and slaps it on a wall, and not want to get one of your own up before his next. In twenty-five minutes about 120 went up, and a fair number were mine. Kevin's had ids on them. Anything nobody could answer went up in magenta.

Paula walked the wall with her list under her arm, and stopped at "Charging suspended".

"Suspended by whom?"

Nobody spoke. Kevin opened his mouth, looked at the sticky a moment longer, and closed it.

"If we paused it, no idle fee is due."

Not one of the eight of us could say who had. So it went up in magenta, in Paula's handwriting. By the end there were ten questions on the wall, and when we voted on them hers got the most. Six.

Friday was a clear, bright morning, with the sun full on the yard. We went back along the wall from the left, and every sticky had to say what had caused it, which was slower and less fun. Kevin stopped at one of his own, a remote start. "I tell the charger to start, and nothing comes back. How long do I wait?"

"Sixty seconds," Doug said. "After that it isn't going to."

Kevin wrote the rule out himself. If the session has not started 60 seconds after the remote start, release the allocation, void the hold, unlock the token.

At 10:12 Rachel's phone buzzed on the windowsill. She read it standing. "Northgate. Forty back, for an hour."

"The handler will apply it," Kevin said. "It's two buses."

"Three more due in by eleven." She was at the door already. "It applied it last time too."

We listened to her go down the stairs. Kevin had his own laptop open on his knees before she reached the bottom. He had said the handler would apply it, and I think he believed that, and he went to look anyway.

I propped my laptop on a chair under the wall, with the live board on it. Limit 160. Draw 76. There was nothing else on that screen for me to do, so I went to the window.

I had a marker in my hand, and I know that because I held it for the next hour. From up there the yard made no sound through the glass. Rachel went along the row. At each charger she stopped and did something at its screen that I couldn't make out, and then she went on to the next. A bus turned in off the street. She showed its driver a flat palm, and the driver stood and waited with the cable. Behind me Linda kept the wall going. People answered her, and stickies went up. From time to time I crossed the room to the laptop, where the number had climbed again, and crossed back, and each time she was one charger further along.

At 10:51 the board said 158. A minute later it said 150, and it held there until 11:12.

"The fifth one plugged in while I was at the fourth charger," Rachel said when she came up. She took the chair she'd had before, and looked along the wall to find our place. Nobody said anything about the hour, to her or to me. I found the cap of the marker in my other hand and put it back on.

Kevin had been in the log. "The handler ran at 10:12. The start handler ran for every bus after that."

"And I set each charger myself. So that's three of us."

Janet phoned before lunch, and I took it by the window. Had the software kept the depot under?

"Some of it. Rachel did the rest. I can't tell you which part mattered."

The line was quiet for long enough that I looked at the phone.

"Eight weeks to the review," Janet said. "And today she was upstairs at your wall."

She hung up. I stayed at the window a good while longer than the call.

In the afternoon Linda asked what rule had been at work that morning. Nobody answered at once. Then Rachel took a yellow sticky and wrote on it without stopping to think: the site never draws more than it is allowed. I read it twice. It was the sentence in the box on our whiteboard, in a hand I had only seen on shift sheets.

Kevin photographed the wall with the yellow sticky in the middle of it. "That sticky didn't bring one charger down this morning." By Monday the photograph was on his second screen.

Linda gave the sticky a name, "Site power budget", one for each site. With the charge point, the session and the id token, that made four things with rules of their own.

The fleet manager was in the room that afternoon. So I asked my question from the week before, in the company Rachel had told me to ask it in. A connector is held for a bus, and somebody else's card taps it.

"Refused," Doug said. "A reservation admits its own token and nobody else's."

"And when the bus is late?"

"Nobody gets it until the reservation goes," Rachel said.

"After how long?"

Rachel looked at the fleet manager. The fleet manager looked at Rachel. From the far end of the wall Paula wanted to know whether anyone was billed for the wait.

<!-- PART 3: before section 4.7 -->
## The story: Where the best people go

On Wednesday Janet came down to the Sessions room with the wall's ten questions typed on one sheet, and stood at the end of my desk with it.

"The two of you can't be everywhere. Where first?"

It was a fair thing to ask two people who had just spent two days on a hyphen.

The week after the wall had begun with names. On Monday's call Paula proposed that nobody say "transaction" in that meeting again, and Doug said that every charger we own sends `StartTransaction`, and that he could not ban the charger. That afternoon Kevin wanted `charge-point` or `chargepoint` settled before another id got typed. I liked it without the hyphen. I also said it hardly mattered: pick one, and we could rename it later.

"`status2`," Kevin said.

That was a column in the old database, and somebody was going to rename it later. So we went looking for the names that get written down with the data, and there were three: the prefix, the id it begins, `charge-point-OHM-SLC-0042`, and the name stored with each event, `charging.connector-reserved.v1`. A name like those is reviewed before its first commit and never edited afterward. The hyphen stayed in. It took me most of Monday and Tuesday to lose that argument.

By Tuesday night the wall's words existed as code: eight commands and eight events, records with nothing in them, and the same 137 tests as the week before. Kevin printed both files, went down them with his pencil, found nothing wrong and signed the printout, which nobody had asked him to do. I took the events over to Doug, who read all eight names aloud.

"It's a good list," he said. "It doesn't do anything."

Janet was still waiting, and all I had to put beside her ten questions was the signed printout.

"Everything on that list matters," I said. It was true, and I could hear as I said it that it was no use to her.

"I can't staff 'everything'. Which one loses us the depot?"

It was mine to answer, and I didn't know. Kevin wasn't going to guess in front of her. Linda got up and drew a square on the whiteboard. Along the bottom she wrote how hard the rules are. Up the side, whether doing it well is a reason anybody buys from Ohmline.

She put card payments at the bottom right.

"We buy those," Janet said. "TallyPay."

"What don't you buy?"

Janet took her time over it. "The thing we sell. A site owner has a connection sized for four chargers, and we run ten on it."

Site power allocation went in the top right corner, with charging sessions a little below.

"So the one piece I can't buy is the piece that failed at 07:40." Janet got out her phone and photographed the square. In two weeks of workshops it was the first thing she could put in front of the board, and she took it upstairs with her. It had cost Linda about a minute and one marker. The sheet of ten questions stayed on my desk.

Kevin had been waiting for Janet to go. He unfolded a drawing of his own. In it every part of Ohmline was an actor with every event stored, Billing included. "Money wants a history. And it's one way to build, and one thing a new hire has to learn."

It was a handsome drawing. It came from the man who in September had turned over a printout and multiplied by hand to show me what four separate parts would cost us. I didn't say so. I phoned Paula and asked what her accountants want to see.

"Tables. A row each, with a date."

"What if we gave them a list of everything that ever happened to a payment?"

"They'd ask me to turn it into a table."

Kevin had heard. He folded the drawing in half. In ADR 0004 Billing got scripts over tables and no actors, and Kevin asked for one sentence of his own in it: a part starts as the simplest thing its rules allow, and moves up by a new ADR.

"Then when Billing does grow a rule," he said, "nobody has to pretend I was wrong in October."

That left the order of the work, and the order was mine to set. Nobody else was asking for it. I went by the square: the budget first, since it was the piece that had failed and the piece Janet could not buy. Paula's question, the one with six votes, I put fourth. I wrote the list out myself, by hand, and I liked the look of it.

On Friday I listed for Janet what two weeks of workshops had produced. It filled a page. She read to the bottom of it.

"And code that decides anything?"

"Not yet."

"Seven weeks," Janet said.

I had the order of the work with me, in my own hand. She didn't ask.
