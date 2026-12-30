<!-- PART 1: before section 9.1 -->
## The story: Nothing changed

Rachel had said come at two, which was when her shift ended, so on the Wednesday before Thanksgiving I drove Kevin and Linda out to the depot through what was left of Tuesday's snow and parked on the street side of the fence.

The depot office was warm and smelled of the kettle. Tomorrow's shift sheet was already pinned up by the door. Tomorrow was the holiday, and the early shift had one name on it.

Linda took the chair by the kettle and laid her roll of brown paper across her knees without opening it. "This one's yours," she said to me. "My twelve weeks end a week on Friday. Rachel's rules don't."

I had watched her do this since September, in one room after another, and would have said I knew how it went: she asked for something small, and then she waited, and people told her things they hadn't known they knew. I sat down across the desk from Rachel, opened my laptop, and typed "Rules" at the top of a page. In October I had put two pages headed "Requirements" on that same desk, and Linda had turned them face down in front of Doug.

I deleted the word. "Give me a morning," I said. "One morning."

"One that happened?"

"One you'd expect."

Rachel thought about it with her reading glasses in her hand. It took her a while, and I let it, which is harder than it looks from the chair by the kettle.

"Your new system lets a driver hold a connector from her own phone," she said. "Today dispatch does it, so this one hasn't happened yet." She nodded at the laptop. "A driver reserves connector 1 here at 07:52."

I typed it into a scratch test and ran it. "Accepted. Held until 08:07."

"Traffic's bad. Ten past eight she's still on the road, and she taps Reserve again."

I ran that. "Nothing changed."

"So she drives on, sure it's hers. Who told her it ran out?"

"Nobody," Kevin said.

"On a switch she'd have heard the line drop," Linda said, from beside the kettle.

"She's driving a bus," Rachel said. "She hears the bus. 08:11. A public driver reserves the same connector."

I ran it. The charge point looked at a reservation that had run out, and gave the connector to him.

"Quarter past, there's a car on connector 1 and two people whose phones say they're right. And I tell her the system did what it was built to do."

Kevin ran the tests. I think he wanted something to stand on. "662. All passing."

"Is her morning in there?" I asked.

He searched, and I could have saved him the trouble, because the row was mine. No test had the driver ask again once her own reservation had run out. None had failed, because none had asked.

"I wrote that row," I said. "Asking twice for something you already have ought to be harmless."

"While it's held, yes. At ten past she has nothing. A lapsed reservation is gone, whoever asks." Rachel put the glasses on. "Where is that tested?"

I turned the laptop round. She went down the screen slowly and read one line twice: `Decide(With("reserved"), ...)`.

"With what reserved? By whom? Until when?"

"It's a helper," Kevin said. "We type in what the charge point would remember."

"Nobody reserved it. Somebody typed that it was." She slid the laptop back across the desk. "If I want to know whether my sentence is in your 662, I have to ask one of you."

She said it the way she would tell a driver which bay was free. Neither of us had an answer. Kevin went looking for the place her sentence would go, and found two helpers that did the same typing, in two test projects. He had written one of them. He had never seen the other.

It was after four by then. The yard lights had come on over the snow, and Rachel had been off shift for two hours. I asked her for more mornings, as many as she would give a new duty officer.

"I'm in tomorrow," she said. "Holidays are quiet."

"Whatever you write, you'll be able to read it when it comes back."

I had no idea how. Linda picked up her roll of paper, which nobody had needed, and didn't tell me whether that had been the right thing to promise.

The building turns the heating off for Thanksgiving. I hadn't known that, never having been in it on one. I had told my mother I had to work, so I went to work, and by ten on Thursday I was alone on the second floor in my coat. The lights on our side go out if nobody moves for a while. I found that out as well. I was trying to type Rachel's morning as a table: a time, what happens, what the answer should be. Twenty minutes west of me she had a depot to herself. By noon I had three rows that I would have been willing to show her, and nothing on my machine that could read them.

At noon I phoned Vernal, because that was when they would be sitting down. It rang for a long time. I could see him getting up, and going round the table to the wall.

"It's me," I said.

"It's Thursday," my father said.

"It's Thanksgiving."

"That too."

Behind him I could hear the table: chairs, a serving spoon against a dish, my mother telling somebody where to put something down. He didn't say a word about my not being at it. He asked if I was at that outfit, and I said I was, and he asked if they had the heat on.

"No."

He let that sit. At the table somebody laughed, at something I hadn't heard. "Who's got the depot today."

"Rachel."

"The one with the cone."

"Yes."

"She got people?"

I looked at my three rows. I knew what Rachel did when a van and a hold arrived in the same minute. I knew she kept her glasses on a cord.

"I don't know," I said. I had sat in that woman's office for two hours the day before.

<!-- PART 2: before section 9.3 -->
## The story: Nineteen lines

On Monday morning there was a shift sheet face down on my desk. It had come over from the depot with the weekend's paper, and I took the way it was lying for carelessness until I had turned it over and then back.

The front was Thanksgiving, and nothing had happened on the front. The back had nineteen numbered lines in blue ballpoint, each with a time, what happens at it, and what the answer should be. Someone else asks at 08:06, they're told it's held until 08:07. They ask at 08:07, it's theirs until 08:22. Rachel had written nineteen of those on a holiday shift, twenty minutes from where I had sat in my coat and managed three.

I typed her lines as the rows of a table, in her words, and Kevin wrote the code that reads them. I left my own row alone. I thought I knew what her line about the driver in the traffic would say about it, and I wanted her line to be the one that said so.

Rachel came over after her shift, with snow still on her shoes, and sat beside me. At ten past four I ran it. One row failed, and before I could read it to her she had read it to me.

"Driver reserves at 08:10. Should be 'expired; reserved for driver until 08:25'. But was 'nothing changes'." She didn't sound surprised. "That's my driver in the traffic."

A test had failed on my screen, and the woman who runs the yard had said what was wrong with it, without help, because the words were hers. I had promised her that on Wednesday with no idea how. I hadn't thought about what she would be reading out.

"That's my row," I said. "It needs a condition."

I opened `ChargePoint.Decide` to write one, and the condition was already there. I had written a row for a reservation that has run out, on the same Thursday as the rest, and it was right, and it was the second of two. At 08:10 her driver fit both: it was her own token, and her hold had expired. The table took the first row that fit.

"Which is first?" Rachel asked.

"Same token."

"Since when?"

"Since the Thursday I wrote all forty-five."

"And I read all forty-five." Kevin had come to stand behind us. "I checked each one was right. I never checked which came first."

It had been in that order for two and a half weeks, under every test we had. Until ten past four I would have shown Northgate that table as the part that was finished, give or take one row. I swapped the two myself. It was four lines. I ran it again, and nineteen passed.

I would have liked her to be sharp about it. Kevin would have been, and I'd have known where to stand.

"Then it's found on a Monday," Rachel said, and turned back to the screen to watch her own nineteen lines go by. She didn't say which other day she had in mind.

She stopped at the door on her way out. "Is anything else in the wrong order?"

"Nothing you gave us a line for," Kevin said.

"And the things I didn't?"

He looked across at his own screen, where the site's power rule had its tests. "Those nobody has asked about."

So on Tuesday we wrote something that writes mornings, a thousand of them, longer and stranger than anyone at the depot would think to write down, and ran the rule through every one. None failed. Kevin doesn't trust a thing that has never failed, so he broke the rule on purpose, and one test stopped and handed him back a morning of five commands. By then twelve more tests carried Amy's names, from a file of charges priced by hand that she keeps herself. "I am not learning C#," she had told him. "I didn't say you should." "You were about to." He was.

On Wednesday Janet booked a meeting room and sat where a visitor would, on the far side of the table with her back to the window. I put Rachel's table in front of her and explained nothing. She read all nineteen rows, and it took her about as long as it takes to read nineteen lines.

"Who wrote this?"

"Rachel. On the back of a shift sheet, on Thanksgiving."

"I can read it."

"So can she. That was what she asked us for."

"How many tests?"

"809," Kevin said.

"How many can Rachel read?"

"Nineteen."

Janet wrote on her legal pad and turned it round so that he could see which number she had kept. "Nineteen is the number I'll use. And the thousand mornings. Can I say it has never failed?"

"Say it held in a thousand mornings we generated. And that when I broke it on purpose, the test showed me in five commands."

"I'll say both. The second is the half I'd believe." She turned the pad back. "Now the one I expect. Where does it run?"

"On a laptop," I said. I had made sure it would be me who said it.

"On a laptop," Janet said. She didn't write that down. Kevin looked at the table. He had said what he had to say about that two weeks before, and he left it said.

Doug had stood by the door through all of it. She asked him whether the sites' numbers could be trusted.

"AssetTrack has corrected five of the sixteen. Eleven left. One still has its priority as `Flet`."

"It obviously means Fleet."

"It obviously meant Fleet three weeks ago. It's still `Flet`. They correct it. We don't guess."

"It's a row in the tests now," Kevin said. "`Flet`, rejected."

"Good. Don't teach it to spell."

Linda had sat through the hour at the end of the table with her hands in her lap, and said nothing. I had gotten used to that, and thought I had stopped looking over. She waited until the others had gone and the door had shut.

"Who runs the next workshop?" she said. "After Friday I won't be here to ask."

I opened my notebook to write down the answer. When I looked at the page I had written the question. The review was at ten the next morning.
