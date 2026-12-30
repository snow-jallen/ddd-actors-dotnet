<!-- PART 1: before section 10.1 -->
## The story: Then nothing happens

The review was at ten on the first Thursday of December, in the drivers' training room above the depot office. There was snow on the yard, and four corners of tape were still on the long wall where Linda's brown paper had hung in October. Somebody had pushed two tables together. We had one side, with Russ in the last chair by the door, and the fleet manager had the end.

Northgate's side was one woman in her fifties. This was Irene, the name Janet had given us in September. She had a paper notebook and a mechanical pencil, and she said no to coffee. I found out later that she had sat for years in Northgate's control room before she ever reviewed an agreement. That morning I only saw that she and Rachel nodded to each other like people who had met, and they hadn't.

She had read the incident report twice, and said so. "On that Tuesday we asked you for 40 kW back. If we asked again this morning, what decides?"

That one was mine, and I had been ready for it since about four in the morning. I showed her the rule and its owner, `SitePowerBudget`, one per site. I gave her Rachel's nineteen lines, and she read them, and then read them again. I told her about the thousand mornings, and the one Kevin had broken on purpose. Irene wrote in the notebook and gave no sign whether any of it was any good. When I stopped she went on writing until she had finished. I managed not to add anything, and I remember thinking that it was going well.

"Now I'd like to watch one thing happen," she said. "A driver at one end, a charger at the other. You choose."

I looked at Linda. I did it without deciding to, the way you put a hand out for a rail. She was looking out of the window at the yard. I waited, and looked again, and she was still looking at the yard. So I looked at Kevin.

"A reservation," he said. "At 07:40 a bus driver reserves connector 1 of charge point `OHM-SLC-0042`, for fifteen minutes."

He ran it. One event came back on his laptop, `ConnectorReserved`, valid until 07:55. "That's the decision. Every test we have agrees with it. There are 809."

"And then?"

"Then nothing happens." He said it in the voice he uses for test results.

Irene's pencil had stopped. "A second driver asks for the same connector a second later. What does he find?"

"Nothing. There's no decision there for him to respect."

"And if your laptop restarts at 07:41?"

"The reservation's gone."

"Who tells the first driver's app that the answer was yes?"

"Nothing we've built."

I had four lines in my notebook in last night's handwriting. I had written them at the kitchen table as a list of what came next, and I read them out now because I wanted one of us to say what was missing before she had to: no identity, no clock, no storage, no mailbox.

"On a server it would do those things," Irene said. I think she meant it kindly. It was the only thing she offered us all morning.

"No," I said. "A server would have a function on it that nobody calls."

She wrote that down. "Where does it run?"

"On that laptop," Kevin said. "The 809 too. None of them has been to the depot."

He had told Janet this question was coming. He had said it in our room two weeks before, for the record, and here it was in nearly his words, and he answered it as if it were news to him as well. He didn't look at Janet and he didn't look at me. I would have found it easier if he had.

"And if we sent this depot a notice at ten past ten?"

"It would meet the old system, with September's fix in it. That closes the one sequence in your report."

"And the others?"

"Me," Rachel said.

Irene turned and looked at her, and for the first time that morning wrote nothing.

The fleet manager had kept quiet until then, and said one thing. "The first bus leaves at 06:10, whoever owns the rule."

"The order of the twelve weeks was my decision," Janet said. "Two weeks ago I was told there was time to run this here or to prove it right, and not both, and that you would ask where it runs. I chose proof."

Kevin studied his keyboard. I had expected to be the one who answered for the laptop. I had never pictured Janet stepping in front of it.

Irene heard all of it out. Then she turned back a page and gave us the outcome, which was conditional and would be in writing tomorrow. No draw over the limit at this depot during the probation, and a single one ends the agreement. By the last Friday of February, a live notice here applied by software in which one component owns the rule, with nobody setting a charger by hand; Northgate would send it that week and would not name the day. And from today, for every notice, a record within one working day of what was asked, what was decided and in what order.

It took me a moment to understand that we hadn't lost. Nobody had said the agreement was over, and nobody had said it was safe. Rachel already had a clean shift sheet on her clipboard.

"One more thing, and it isn't a condition," Irene said to Janet. "I'd like to hear when something changes. Not when it's mended."

"You will."

"Thank you. That's what I needed." She closed the notebook.

Russ caught up with Janet on the stairs. He hadn't spoken in the room. "I'm going to ask Northgate what the bigger connection costs," he said, "so there is a second piece of paper." He went on down ahead of us, in no hurry.

Janet stopped on the landing with her coat over her arm. "What comes first?"

"Somewhere for it to live," I said. "Then those four."

"This time I'd like the part that runs."

"It has to be both."

"It was one of them this morning."

<!-- PART 2: before section 10.3 -->
## The story: While the journal is empty

By Friday afternoon there was a process running on my desk. If you asked it whether it was alive, it said `alive`.

"That's its whole conversation," Kevin said. "I checked."

I had asked it more often than I would have admitted. It was Linda's last day, and nobody had mentioned that since nine. She was at the end table, reading, with her roll of paper propped against the chair, and I had a sentence ready for her. I'd had it since Wednesday night. It had "twelve weeks" in it and the word "taught", and I had taken "grateful" out twice and put it back. At lunch, at his desk, I had tried it on Kevin over his sandwich. He said it was accurate, and that she would dislike every word of it.

Janet came down at two with Northgate's letter. It was addressed to her by name, as the officer accountable for each condition, and every record was to go over her signature.

"Three conditions and one name," she said. She put it down on Linda's table and not on ours. "I can extend you. Twelve more weeks, same terms."

I hadn't known she was going to offer. For about three seconds I had another twelve weeks of somebody at the end of the table.

"No, thank you," Linda said. "The first twelve were about what the rule is. The next twelve are about whether it runs, and I know telephone switches, not chargers."

"I've paid for worse."

"And if I stay, the questions stay mine." She nodded toward me. "She waited for me twice yesterday. I was looking out of the window on purpose."

I had worked that much out on the drive home. It was different hearing it said, with Janet standing there, and I got out from under it the quickest way I know, which is with a plan.

"We store one `ConnectorReserved` tonight," I told Janet. "In the default format. We pick the format properly next week." After Thursday I wanted her to go back upstairs with one thing that had been written down somewhere a restart couldn't reach.

"`status2`," Kevin said. "That was going to be fixed later. Later turned out to be after the first row."

He had tried the default on a branch before lunch, and he turned his screen round. Near the front of the stored reservation was a name: `Ohmline.Charging.Domain.ChargePoints.ConnectorReserved, Ohmline.Charging.Domain`.

"Which of these names are written down with the data?" Linda said. It was his own question, from October, and he knew it when he heard it.

"The namespace, the class and the project. The one we chose, `charging.connector-reserved.v1`, isn't in there."

"It's one row," I said. "I'll delete it on Monday."

"Then that isn't stored. It's a demonstration." He turned the screen back. "Which did you want to show Janet?"

Janet looked from him to me. "Is anything stored today or not?"

"No," I said, and it cost me something. "Next week. The format, and then the first row."

"And if you get the format wrong?"

"Then we get it wrong while the journal's empty," Kevin said. "A mistake in an empty one costs nothing. I don't know another day I'll be able to say that."

She took the letter back upstairs. Kevin printed the stored names, twenty-four of them now, and went down the page with his pencil. Around four he looked up, at Linda.

"October. The workshops. Did that need four weeks?"

"No. Three. I should have had you write one rule partway through, and watched it fail."

"That's a week of Rachel in the yard."

"Yes."

She didn't dress it up and he didn't press. He went back to his names. I sat with my sentence and waited for a gap of the right shape. Twice I thought I had one. The first time she turned a page, and the second time Kevin sneezed.

At five she put her coat on and stood the roll of brown paper in the corner by the whiteboard.

"Keep it," she said. "It's most of a roll."

She said good night to both of us, as she had every other Friday, and went, on time. I still had the sentence.

<!-- PART 3: before section 10.7 -->
## The story: Ten days

The Thursday after Linda left there was a new machine under Matt's desk, and Kevin and I went to his corner to tell him what it was for. Matt let us both finish before he said anything.

"What do I look at when it breaks?"

Kevin opened the journal, which was a file now, and read him one morning of `OHM-SLC-0042` row by row.

"Who's allowed to change one?"

"Nobody."

"You."

"Nobody."

"So it's a log nobody's allowed to tidy." Matt wrote that on his whiteboard, in capitals. "First one I've had."

That was how Matt joined. Until then he had heard about our work the way he heard about everybody's, by being phoned when it stopped. By the Monday we had 1,093 tests, all passing, which Kevin no longer took as news from the depot, and Janet came down to ask when the depot would start obeying the new system.

"Not on what we've tested," Kevin said. "First it listens. Nothing at the depot obeys it until it has agreed with the yard for ten working days running. A day it disagrees, zero. Rachel says whether a day agreed."

I would have said it sooner and softer, and she would have heard a date in it.

"My name is on the letter," Janet said, "so it's my condition too. Ten."

The tap went on that morning: from then on the old system sent Matt's machine, which we had started calling the pilot, a copy of everything it was asked at the depot, and ignored the answer. The pilot started with a new journal and nothing in it. In the depot office a second display went up beside the live board to show what the pilot had decided, and that was the comparison. After her shift Rachel sent Kevin one line. The pilot had agreed with the yard all day, and it had not met 0043, which was at the vendor.

"That's a day," Kevin said, and wrote a 1 under the sentence in the box.

He wrote a number there every afternoon that week, each under the last, and I got into the habit of being in the room when he did. It was the first week since September that had ended better than it began. On Friday the box said 5. The office was shutting for two weeks, people were carrying their plants home, and Janet stopped in our doorway with her coat on.

"Can I tell the board the first week back?"

I did the sum while she was still asking, which felt like thinking. Rachel was working the closure. The comparison didn't take holidays. We would be past ten before anybody was back at a desk.

"Yes," I said.

Kevin looked at the box. He didn't look at me.

I drove to Vernal on Christmas Eve and stayed three days. At the sink, with a dish towel in my hand, I promised my mother that the laptop would stay shut until the fourth. I meant it when I said it, which is how I mean most things.

On New Year's Day it was open on the kitchen table. The inversion had been down on the valley all week, a gray lid with the mountains gone behind it, and from the window I could see the neighbor's carport and not much else. I had been thinking about the first week back since I got home. From what I could see of it, the comparison had gone on agreeing with the yard right through the closure. But what was agreeing was the build from before Christmas, and the one we meant to switch to had never heard a bus. I had said yes to a date. It seemed the careful thing to let the new build hear a few buses before I stood behind it. So I put a release candidate on the pilot's node, from my kitchen, on a holiday, and watched it start.

The phone rang. My father phones on Sundays at six. This was a Friday afternoon, and I had it to my ear before I had thought about who it might be.

"It's your dad. Happy New Year. You working?"

"No."

I was looking straight at it. He said good, and told me about the snow on the pass: how far up they had plowed, and who had tried it anyway. I made the right noises in the right places. While he talked I looked at the sill, at the glass insulator he gave me when I moved out. On the screen the candidate was agreeing with everything it was sent. I remember being pleased, and thinking that I would tell him about it some Sunday, once it had worked.

The call lasted as long as his coffee. The candidate had not been on an hour when there was a line in the comparison that I couldn't explain.

I read it several times. My first thought was the box, and what one bad day did to the number in it. I took the candidate off, and sat and watched the comparison go on agreeing, line after line, until it was dark enough outside that the window had my kitchen in it. Afterward nothing looked different.

I closed the laptop. I didn't phone Kevin, or Matt. There was nothing to tell them, was how I put it to myself: it had been on, and now it was off. The insulator on the sill had my pens in it.
