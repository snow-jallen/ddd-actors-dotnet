<!-- PART 1: before section 5.1 -->
## The story: 09:41 or 10:05

On the third Monday of October Paula read out, on her call, a session that was still open, and Doug told her it had closed on Friday. "Mine isn't finished until the money has moved," she said.

Two weeks earlier it had been "transaction". I had a page with three meanings on it from that morning, and I was not going to sit through forty minutes of the same thing about a second word. For five years I had been the person at Ohmline who says what a field means. So when the call was over I went to the whiteboard and started a class called `Session`, in black, with the three things I was sure of: a connector, a tariff snapshot and a list of meter readings. There had been snow on the peaks overnight, the first of the season, and you could see it from the window by Kevin's desk. It felt like a morning for getting something settled.

Before lunch Hannah came over from Finance IT, because I had asked her to. I had never worked with her. I offered her a chair, and she said she wouldn't be long. She heard out my explanation, asked who else would be writing on the board, and asked when. Then she copied three lines off an index card, in green: a hold reference, a receipt number and a captured amount. She put the cap back on the marker between each.

After lunch it was Tony. He had come straight off a call with the roaming hub, and he was delighted to find a whiteboard with room on it. The hub has its own session id, he told us, and something called a charge detail record, and its own status values, and he said "charge detail record" as if we had all been saying it for years. He wrote the lot up in red. He ran out of board and turned the last of it sideways up the margin, and stopped a finger's width below the corner Kevin had boxed off in September.

While he wrote, I counted. Janet had said seven weeks on Friday. Thanksgiving came out of those, and so now did however long it took three teams to agree on what a session was. I had come in that morning meaning to have it done by lunch.

"Nine fields," Kevin said from his desk. "Three colors."

Hannah had come back to see what had become of her three lines. She was standing inside the door, no further.

"Try it on a real one," I said. "A car stops drawing power at 09:41 and stays plugged in until 10:05. When did the session end?"

"09:41," Tony said. "The energy stopped. For the hub that's the end of it."

"10:05." Kevin had stayed where he was. "The grace period for the idle fee was running, and the connector was still occupied."

"Billing doesn't care about either time," Hannah said. "For us a session exists once it has a price."

Nobody seemed embarrassed except me. I stood there in front of my class, which that morning I had thought of as the place where the answer would go.

Kevin came over then and took the black marker. Above all of it he drew a base `Session`, for whatever the three had in common, and under it a smaller one each for Charging, Billing and the hub. It was what I would have drawn, about a minute later.

"When one of us wants the top box changed," Hannah said, "who approves it?"

"We'd review it together," Kevin said.

"The hub has hundreds of members," Tony said, quite kindly. "I don't think they come to reviews."

Kevin put the marker down. He lined it up with the others in the tray.

For a moment the only thing happening in the room was Tony, with his head on one side, reading his own margin.

Linda had been at the back of the room the whole time. "Hannah. Could you write one page on what a session is in Finance IT, and nothing about anywhere else? By Thursday."

"It'll be a short page. A reference and an amount." Hannah nodded toward my three lines. "I don't want her meter readings."

"Emily, the same for Charging. Yours can say 10:05."

Kevin looked up at that.

"And mine?" Tony said.

"Is roaming something Ohmline has built?"

"It's something I've had four calls about."

"The hub's page belongs to the hub."

Tony took it well. He takes most things well. He went off to his next call, and Hannah went back to Finance IT with her card.

So I had a page to write by Thursday. Another was coming from Finance IT that was not going to match it, and there was a whiteboard in three colors, which I could at least do something about. When only Kevin was left I picked up the eraser.

"Leave it up."

"It's wrong."

"It's why you're writing a page." He had gone back to his desk and was looking at the board over the top of his screen. "Your page will have rules on it. Where does everything else go?"

I hadn't thought about everything else. I had one hand on the eraser still.

"Pick a place before I need one. Or I pick, and you know where I'll put it."

<!-- PART 2: before section 5.8 -->
## The story: What to tell the board

The depot's grid limit is 200 kW. I had been saying that number since September, and on the last Wednesday of October I found out where it was written down, which was in AssetTrack and nowhere else. Doug had the nightly export open on his second screen in charging operations: forty rows, one for each connector. He stood behind Kevin and me and read down the columns with no expression at all.

"Power. `200 kW`. `200000W`. `0.4 MW`. Priority. `Flet`. `Pubic`." He didn't slow down for it. "Time zone, `America/Denvr`."

I said what anybody would. `Flet` is Fleet. We fix the typos on the way in.

"And the typo none of us has seen?" Kevin said. "The code meets it next month, makes up its own mind, and a car charges ahead of a bus. A guess is a decision nobody made."

So nothing was going to be guessed, and we went down all forty rows on that understanding. A blank priority stopped us.

"Rejected," I said. "By your rule."

"Public," Doug said.

"That's a guess."

"It isn't. Fleet goes first because a contract says so, so somebody has to have said it. Blank is Public. Put down that I said so."

Kevin put it down. In the end nineteen rows came through, five were set aside, and sixteen were rejected. The sixteen went to Doug.

"They should," he said. "Nobody is going to run a depot on a number I never saw."

Late on Thursday Janet asked me up to her office. There was a man in the other chair, and it took me a second, because the one time I had been in a room with Russ he was leaving it. He stood up when I came in. When he sat down again he had a sheet of paper on his knee, and I knew it. It was the list Kevin printed in September, the one Janet folded and kept.

"Suppose I find you a third developer," Janet said. "What does she read first?"

I turned my laptop round on her desk. "Thirty-one projects. Most of them are empty, so she'd be quick."

Nobody smiled. Russ asked whether he might ask something. He is a very polite man. "Seven weeks. What have they bought that I could put on an asset register?"

"Six canvases," I said.

He wrote it down.

I went on, because stopping there was worse, and I heard each thing as it left my mouth.

A map of who waits for whom. We had drawn it on Tuesday afternoon, in a two-hour workshop with a chair for each of the five teams and one for Janet. Janet had asked whether this was about who reports to whom, because she had a chart for that. Who waits for whom, Linda told her. "I don't have a chart for that," Janet said, and Hannah said, "No. I looked." I was on the map myself. That same morning I had walked over to Finance IT to tell Hannah I was renaming one field, and she had turned to her wall calendar and asked which quarter I wanted it in. I said I was thinking Thursday. This was Thursday, and the field had the name it had always had.

A build that refuses the wrong reference. The first thing it ever refused, as `OHM0001`, was Kevin's own commit from ten to six the Friday before, which I had approved from the stairs with my coat on.

And the thirty-one projects, which were still on the screen between us. The piece Janet can't buy was one folder among them, `Ohmline.SiteEnergy.Domain`. I scrolled to it. It looked like the thirty others.

"The names are all accurate," I said.

Janet looked at the folder for longer than there was anything in it to look at. "They're also all the same size."

Russ smoothed the list on his knee. "This has prices on it," he said to Janet, mildly, the way you might mention that a thing came with a warranty.

Janet didn't answer him. "The page I asked you for in September. I want it written again. When Hannah wants a week of you and Doug wants the same week, I get the phone call, and I'd like a page that takes it." She stood up. "Tomorrow is my early shift at the depot. Come to me, and bring Kevin. The buses start coming back at 07:40."

Russ folded the list lengthwise and put it in his inside pocket.

Friday was the day before Halloween. There was frost on the hatchback when I came out to it, and I drove west looking through a cleared patch the size of a dinner plate. I parked in my usual place outside the fence. The sun wasn't over the mountains yet, and the yard still had its lamps on. Janet stood by the office door with a legal pad held flat against her chest, watching the night buses come back. Kevin had beaten me there. He had left about a bus length between himself and Janet.

Rachel was working down the row with her clipboard. A bus backed in, its driver climbed down with the cable, and by the time the cable was home she was at that charger, setting it by hand. Then she walked to the next. She had done it on most mornings since September. I had watched it once from an upstairs window. At ground level you could hear it, the backup alarms and then her shoes on the concrete between them. A hold lasted fifteen minutes now. She and the fleet manager had settled that the week before, on the number Kevin typed because he needed one.

"Seven weeks gone," Janet said. She didn't turn her head. "Five until Northgate reviews the depot. What do I tell the board you have?"

I gave it to her shorter than I had the afternoon before. It did not improve outdoors. "Six canvases. A context map. Thirty-one projects. A build that refuses the wrong reference."

"And 184 tests," Kevin said. "Forty-seven check that the pieces stay apart. The other 137 we had already."

"I can't put a test count in front of the board." A bus swung in past us, and she waited for the noise to go by. "If 07:40 happens again on Tuesday, what answers it?"

"The old system, with Kevin's patch from September. And Rachel."

"The patch closes one sequence," Kevin said. "The one we found."

He had moved up next to me while I was talking, with his hands under his arms against the cold. He said the next thing looking straight down the row.

"A hundred and eighty-four tests, and not one of them would have failed that morning."

I had been hunting for a gentler way to put that. He had saved me the trouble, about his own count, and I was grateful and annoyed in roughly equal parts.

I had driven out there meaning to explain the map. What I said was something else. "The next thing we write is the rule that failed at 07:40. Nothing goes ahead of it."

It stayed in the air for a moment with my breath. I had not asked myself what would have to wait behind it, or whether we knew enough yet to write it at all.

Janet turned and looked straight at me, for the first time that morning. "The page is one page. Tonight."

I nodded.

"The rest is a condition. I have money for Linda's last five weeks, or I have money for the list Kevin gave me in September. I don't have both. If anything goes ahead of that rule, I cancel her weeks and it's the list."

I knew whose arithmetic that was. I had watched him fold it and put it in his pocket. Five weeks of Linda. It had never occurred to me that she was a line somebody could cancel.

"Nothing on that list stops 07:40," Kevin said.

"No." Janet had not taken her eyes off me. "But the board can read a purchase order. They'll ask me when."

A bus backed into the last bay. Rachel was there before its door opened.
