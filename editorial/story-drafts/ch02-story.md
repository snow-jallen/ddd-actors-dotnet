<!-- PART 1: before section 2.1 -->
## The story: Which one do I void?

I had spent the weekend after that first Friday looking for something small. Kevin had asked for one thing he could read all of, and run, and break, and by Sunday night I had a page of candidates on the kitchen table. Every one of them needed all the others before it would do anything.

On Monday morning, the day before Nicole put on the vest, Sam found it for me without trying to.

The tickets Sam can't answer live on the left-hand side of the support desk. That morning two receipts lay in the middle of the desk, side by side, with a pen across both, and Kevin and I had been sent for. He and I had never walked anywhere together. I spent the length of the floor failing to think of something to say that wasn't about his laptop and my build.

"Same connector," Sam said. "`OHM-SLC-0042/1` at `slc-depot`. Same minute, 17:58 on Friday. One driver tapped a card on the charger. The other pressed 'Start charging' in the app. Which one do I void?"

Kevin had brought his laptop and was already in a log. "They both went to the prototype."

I knew the prototype as a repository with Kevin's name all through it. What I hadn't known, until Doug walked me past it on Thursday, was that you could put a hand on it: a mini PC on a shelf in the depot's electrical room, with a strip of tape across its case and TEMPORARY printed on the tape in marker. I had wondered who at the depot wrote such careful capitals. Five months before, Kevin had built the depot a charger status service. It took him two weeks, and he meant it to last a few more. It kept each connector as an object in memory, fed the board in the depot office and answered the driver app, all from that shelf.

"The temporary one," Sam said. "Five months."

"It was temporary when I wrote that."

So that was whose capitals they were.

He read us the log. The card had come first and the app a few milliseconds behind it. "Each one checked the connector was free, waited 40 ms on the token service and recorded a session. And they'd both checked before either of them recorded."

Both drivers had been told "Charging started". One car was plugged in. The system kept one session, whichever was written last, and that was the app's.

"The app's driver was still crossing the car park," Sam said. "She got to the charger and found a car on the cable and a man putting his card away. So the one your system kept is the one that didn't happen." Sam took the pen off the receipts and wrote VOID across the app's.

I thought about her standing at that charger with a phone in her hand that said "Charging started", looking at somebody else's car.

"It's the depot again," I said. "Smaller."

"It's forty milliseconds of token service." But he didn't scroll away from it.

He sat down at the end of Sam's desk, very straight, and started to type. I write APIs. An API is a polite thing: somebody asks and it answers, and if two people ask in the same instant you assume that somebody further down has thought about that. Kevin was the somebody further down. Before Sam had finished the next phone call he had a test that held each driver inside the token check until the other one arrived, and both starts succeeded. He ran it again, and they both succeeded again.

Sam watched it go red twice. "On Friday it went wrong once. You've got it to go wrong every time. And that's better."

"Much," Kevin said.

The fix took him ten minutes. One lock around the check, the token call and the write, and after that exactly one start, on every run. It would be on the mini PC that night, he said. I watched it go green and had the feeling I'd had on Friday at noon, when his patch went out to every site: that he would be finished before I had started. On Friday I had waited for Linda to tell him it was the wrong kind of fix, and she had called it a good patch. Linda wasn't at the support desk.

"What does the lock do while that call is slow?" I said. "Not 40 ms. Four seconds."

"It's held. Everything for that connector waits behind it, on a service that isn't ours." He could have stopped there and left me my point. "And it's a lock in one process. The day somebody runs a second copy there are two locks, and Sam gets two receipts."

"Is somebody going to run a second copy?" Sam asked.

"Nobody was going to run the first one for five months."

He turned his chair around to face me. "I said show me on something small. One connector, two drivers. Show me here."

I hadn't expected to be asked at somebody else's desk, with the phones going and Sam holding a voided receipt. I talked too fast. "No lock. Nothing touches the connector except one loop. A request leaves a message in a queue and goes away, and the loop takes them one at a time. We write it by hand, so there's nothing in it you can't read. It goes in a folder called `learn`, and nothing in it ships. Give it this week."

"A week. On code we throw away."

"One of the twelve. I know."

I wanted him to say yes. I would have settled for a nod. He looked at the two receipts, and then at his green test, and I could see him naming another one.

"Fifty drivers at once, on yours. If two of them start, we stop, and the lock is the design."

<!-- PART 2: before section 2.8 -->
## The story: A folder called learn

On Friday afternoon I heard Doug's keys in the corridor before I saw him.

"Firmware," he said from the doorway. "The vendor keeps a catalog of the latest version for each model, and I want to know which of mine are behind. The catalog's slow. Some days it isn't there."

He said it to Kevin, and I couldn't complain. It was Doug who had moved him.

By Thursday we had about two hundred lines, written by hand, and Kevin had read every one of them. I had Akka.NET 1.5.76 open, which did everything our two hundred lines did and which he hadn't read. Then Doug came by to see the week's work. He had read the page I owed him, he said, and it was short. I chose to hear that as praise. He described two chargers we had nowhere to put: one that reconnects and can't be asked anything until it has said what it is, and one that drops off the network without a goodbye, while the board goes on calling it available. Kevin asked how many heartbeats he let one miss.

"Type one," Doug said. "The last two rewrites typed all of theirs and never asked me anything, so you're ahead."

Kevin typed three, and said aloud, to the room, that three missed heartbeats was his number and not Doug's. Then he took the framework, on his terms. Every feature would get a test before he believed in it.

So on Friday the firmware got a test. Kevin's first version waited for the catalog inside the actor and then replied. The test passed, and he turned the screen toward Doug, who wasn't interested in the green.

"What's it doing while the catalog takes its time? And the next one who asks it something?"

I sat back to enjoy that. Since Tuesday the one asking had been Kevin, and the one being asked had been me.

By Tuesday afternoon fifty threads had tried to start my connector, and one of them got it. I didn't get a minute with that. I had said at the support desk that it would work, talking too fast, and it had worked. Kevin read the one green line. Then he pointed out that the board in the depot office asked his service what every connector was doing, all day, and that mine could be told things and couldn't be asked.

That was the week. Whatever I got working, he found the next thing it couldn't do, and he was right every time, which I was coming to think was the worst thing about him. He wrote a subscriber that threw an exception, and no test went red: my connector's loop had ended, and everything sent to it afterward was dropped. "It didn't fall over," he said. "It left." So we wrote something to watch the connector and start a new one behind the same address. The new one came up saying it was free, with the first driver's car still on the cable. Kevin went to the box on the whiteboard, and under the sentence and the blank after "Owner:" he wrote that a restarted connector forgets its session.

Now Doug had done it to him, in two sentences, and Kevin took it better than I had. He answered with a test. He held the catalog's reply back and sent the actor a ping, and for 300 ms nothing came.

"Everything waits behind one slow vendor," he said, and wrote the longer version, the one that doesn't wait. When he had it he made the catalog fail on purpose. The screen filled with errors, and under the errors was a line saying that every test had passed.

"That's the vendor," Doug said. "That's the most accurate thing I've seen on this screen."

"It's a catalog I faked."

"And my list?"

"You get a test that says we could make you one."

Doug took that as about what he had expected, and the keys went back down the corridor.

By the middle of the afternoon the sun had come around to Kevin's window, and the charger's actor was running inside a web application. Kevin stopped it and read a line out of its log. "'Host is stopping: draining charger twins.' It says goodbye. That's more than the chargers do." He ran everything we had: 46 tests, none failed. "The runtime I'll take." His eyes went to the box. "Bar that one."

From Kevin that was a yes with a footnote, and I took it. On Monday I couldn't get a nod.

Linda had come in behind us with her roll of paper under her arm, and she was reading the names of the tests down Kevin's screen. "Which rule does the connector actor run?"

I wrote it on the whiteboard, outside the box: a connector hosts at most one session.

"Who at the depot told you that?"

"Nobody," Kevin said. "I typed it into the prototype five months ago. It seemed like something a connector would want. The three heartbeats are mine as well, and every status. All but one." He didn't look at me. "`"Reserved"` is Emily's."

It was, and I felt it in my face. A couple of weeks before the depot went over its limit, a one-line ticket had asked for a way to let dispatch hold a connector for a bus. I added a string, and a color for it in the driver app. Kevin approved it in minutes. The check that starts a session never looked at it.

"And a reserved connector," Linda said, "when somebody else's card taps it?"

"The card starts a session. The label doesn't stop anything."

"Is that what the depot wants?"

"I don't know. I never asked."

"Who would know?"

"Rachel."

Rachel works the early shift, and had gone home at two. I had her number. I got as far as finding it. But it was past four on a Friday, she was a name on a shift sheet to me and I was nobody at all to her, and the question had kept for weeks. I had an early shift of my own at the depot on Thursday of next week. I could ask her there, standing at the connector. I opened my notebook and wrote "Reserved: ask Rachel" at the top of Thursday's page. Linda watched me write it, and then went back to the names of Kevin's tests.

We were packing up when Janet stopped in the doorway with her coat over her arm. "Is that the rebuild?"

"It's forty-six tests in a folder called learn," Kevin said.

"Out of how many?"

"There isn't a how many."

"It isn't a number I can take upstairs. Is any of them the rule that failed at the depot?"

"No."

"Whose rules are they?"

"Mine. I typed them."

Janet looked at the blank after "Owner:".

"Ten weeks," she said, and went.
