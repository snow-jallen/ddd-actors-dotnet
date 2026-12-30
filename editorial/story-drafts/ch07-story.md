<!-- PART 1: before section 7.1 -->
## The story: Three things at 08:07

Rachel's shift sheets have a space at the bottom headed Remarks, a space designed for the word "none". On the sheet for the first Wednesday of November she had written three lines in it. That sheet hung on our whiteboard long enough that I have the three lines by heart, and I have Doug, who was standing in the yard with his laptop open when they happened.

At 08:07 three things arrived inside one second.

Dispatch had put a hold on connector 1 of `OHM-SLC-0042` at 07:52, for a driver who hadn't come. A hold lasts fifteen minutes, and the only thing at the depot that counted them was Rachel's watch. The fifteenth minute came round as a van driver pushed that connector into his van.

"That one's reserved," Doug said.

Rachel looked at her watch. "Up to 08:07. Not at 08:07."

The van stayed where it was.

Two bays along, according to Doug's laptop, a fifth car was asking for 50 kW while four others shared the 190 the depot may draw. Five into 190 is thirty-eight each, and thirty-eight is what they got.

And a charge point that had dropped off the network ten minutes earlier came back, and sent in every meter value it had saved up while it was gone. One of them was lower than the one before it.

"Meters don't go down," Rachel said. "So what has the car had?"

"Count on from the last good one. And keep the low one." Doug didn't sound pleased about it. "Somebody has to go and look at that meter, and it'll be me."

None of the three was a fault, so they went under Remarks: the van may charge, all five get 38, the low reading kept for Doug. Eight minutes later Northgate's notice came in, and she wrote nothing more for an hour.

A week on, the sheet was the next paper on our board, and I had read it often enough to resent her handwriting.

"Nothing went wrong," I said. "So which code decided?"

"For the van? None. Rachel decided, by standing still." Kevin had the new code open, and he scrolled through it for me. It didn't take long. "We have a `Power` now, and a `TokenUid`, and a `MeterReading`. None of them knows where her three lines live. Or which goes first when two turn up at once."

I owed Janet the rule in a week and something on a screen in two days, and I did what I do. I drew a box on the whiteboard, well clear of Kevin's corner, and wrote `Depot` in it.

"Everything at the depot goes to this. One at a time. Then nobody ever has to ask which goes first."

I had drawn a box very like it in September. I told myself this one was different, because this time the rules were inside.

Kevin came over and drew a line into it. "Say the charger gets there first. Doug says one that's been away long enough comes back with a few hundred readings, and every one of them is a decision." Behind the charger he wrote the van, then the fifth car, then dispatch's hold for the next bus. "So the van driver is standing there with a cable in his hand while your depot reads a meter he has never been near."

"And the next bus is behind him."

I could see the whole line of them, which was the trouble. I wiped `Depot` out with the side of my hand.

"All right. If it isn't one box, which rule would each of them own?"

It was out before I knew whose question it was. Linda wasn't in the room. Kevin looked at me a moment longer than the question needed. Then he got up and stood in front of Rachel's sheet, and we went down her three lines with it.

By lunch there were four names where the box had been, the same four that had hung on the wall in October, and I wanted a page under each before anybody wrote any code.

On Thursday the board had a grid on it. A connector can be in five states and can be asked nine things, which makes forty-five pairs, and by four o'clock I had answered most of them, one row of a table each. What was left were the pairs nobody would ever send. Janet was owed her screen in the morning. I wrote one last row for anything else: nothing changes.

Kevin read it over my shoulder. "I'm not reviewing that."

"It's one row."

"I've met that row. It was green."

He meant the depot's board in September, and the bus. He didn't say whose label had been under the paint.

"Which of those pairs can't happen?"

"A cable comes out of a connector that's been taken out of use. Then nothing changes."

"That's an answer. Give it a row of its own. This one answers pairs you haven't read. The day the Gateway team gets the sixth state it's been asking for since October, this row answers for that too, and the build doesn't say a word."

"It's Thursday afternoon, Kevin."

"It was a Wednesday morning when the bus left."

I deleted the row. The build stopped and named a pair. I answered it, and it named another. For one of them I had to phone Doug, who told me that nobody closes a bay while a car is charging in it, in the voice of a man asked whether buses have wheels. So that pair was a refusal. It got dark outside at some point and I missed it.

The last square was filled in a little after seven. Kevin stayed and read every row, all forty-five, and his whole review was one word: "fine".

I printed the table and drove home with it on the passenger seat. I was sure of it.

<!-- PART 2: before section 7.8 -->
## The story: Owner

Janet got her screen on Friday the thirteenth. It was a table, and she read the row about the van twice.

Kevin and I spent the rest of that afternoon on an argument of his. When a charge point restarted, he wanted it to run everything that had ever happened to it past the rules again on its way back up, because he didn't trust whoever had written it down. I put Rachel's sheet on his desk. Suppose we tightened a rule one Friday, I said, so that a hold covered its last minute. On the Monday a restart would refuse a van that she had stood and watched charge. He gave it up without any more help from me. Going in he could be as hard as he liked, he said, and coming back he only got to read.

On Tuesday Rachel came over after her shift to watch her own Wednesday on Kevin's laptop. I had never seen her in our building. She found her shift sheet on our whiteboard before she found a chair, put on the reading glasses she wears on a cord, and read it through as if somebody else had filled it in. Then she stood behind Kevin, though he had pulled a chair out for her.

The box was in its corner above us. It still held the sentence, and "Owner:" with Linda's empty line after it, and under those Kevin's note about a restart. People had been writing round that blank for two months.

Kevin played the morning and read the numbers out as they changed. "Four cars at 47.5. A fifth asks for 50, and all five get 38. At 08:15 Northgate asks for 40 back, and each of them drops to 30."

Rachel said nothing, and I took that for admiration.

"That's not what I did."

"Then it's wrong." He already had a hand on the keyboard.

"Leave it." She took the glasses off. "I paused cars. Off, not down. I have two hands. To turn five cars down I have to get to every one of them. If nobody has to walk, they all come down in the same second, and that's the right answer. Don't copy me."

I wrote that down. I don't know why. Nobody in the room was going to forget it.

"Buses first, though," she said. "That's the contract."

"It's in. Fleet, then public."

"Show me with the yard full."

She told him what to put in it, bay by bay, as if she could see it from where she stood. A bus came in, and its charger wouldn't run on as little as was left, so it waited. Then a car pulled into a public bay, wanting less. Kevin ran it. On the screen the car was charging and the bus was waiting.

"He's gone ahead of my bus. The bus has a route to run. The car has a driver who can go and find a coffee."

"It did what I wrote," Kevin said. "That isn't a defense."

She had been in the room twenty minutes. He changed the loop while she watched, and kept her yard as a test.

I was at the box by then, with a finger on his line about a restart. "It doesn't have to keep who got what. After a restart it can work the shares out again. Arithmetic doesn't change."

"I changed it four minutes ago. And on Friday you told me a replay doesn't get to check anything. If the rule told five chargers 30, write down 30. Record what was granted."

"That was my argument."

"It was a good one. I kept it."

I had waited since September for Kevin to tell me I'd been right about something. I hadn't pictured it arriving as a correction, and I stood there with my finger on the board, absurdly pleased.

Then I picked up a marker and looked at Kevin, since it was his box. He was typing. So after "Owner:" I wrote `SitePowerBudget`, and beside it, smaller, "one per site". I erased nothing. That made three people's handwriting in the corner, and mine was the worst.

Rachel came round Kevin's desk to read it. "So that's not me any more."

"Tomorrow morning it's you," Kevin said. "This runs on my laptop."

She nodded as if he had told her the time, and went home.

On Wednesday Janet came down before I had my coat off and walked straight to the corner. "There's a name in it. So it's done."

I had imagined her saying the first half of that.

"It's written," I said. "It runs when Kevin presses a key."

Kevin pressed it. "566."

"566 what?"

"Tests."

"I couldn't put 184 in front of the board either." She kept her eyes on the box. "What would it take to have that running at the depot before the review?"

I answered before Kevin could. "More than the two weeks we have. And then there's nothing left to prove it right with. Rachel found a car getting ahead of a bus in twenty minutes. I want to know what else is in there before a charger does what it says."

"So I stand in front of Northgate with a rule that has never touched a charger."

"With a rule you can show them is right."

She looked at the sentence, and at the name after it. "Then prove it."

"For the record," Kevin said, "Northgate will ask where it runs."

"I'll tell them whose choice it was."

She went back up without saying whose. Kevin pressed the key again. It still said 566.

On Sunday at six the phone rang, and I let it ring twice.

"It's your dad."

He said there was snow on the pass, and that the plows had been over it twice since Friday. I knew why he was keeping count, and I told him about the rule instead.

It had an owner now, I said. One for each site, one thing that decides what every charger gets, and nothing else is allowed to. I had been saving it for him since Tuesday. It sounded smaller in my kitchen than it had on the whiteboard.

"Where's it live."

"On Kevin's laptop."

"That the fellow who built the old one."

"Yes."

He didn't say anything to that. I had started on why it was all right when he went on.

"We hung tags," he said. "You open a switch to work a line, you hang your tag on it. The man who hung it is the only man who takes it off. I had mine on a switch one time and a fellow walked up to close it, because the board at dispatch said that line was clear. He got to within a few feet."

I waited for the rest. In all the suppers I ate in that house I had never heard this one, and I wanted to know what had stopped the man. He didn't say. That was the story, and he had told it.

"So this Kevin's got the tag," he said.

I started to say that nobody had it, and then that Rachel did, and I was no further than "Well" when the bedroom extension clicked.

"Emily, what time on Thursday?"

I had meant to tell them on Tuesday. Then on Friday. I looked at the insulator on the windowsill.

"I'm not coming. The review is a week from Thursday."

Nobody said anything. I could hear the cord of the wall phone stretch.

"I'll let you two talk," my mother said, and for once she hung up.
