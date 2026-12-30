<!-- PART 1: before section 20.1 -->
## The story: Before lunch

Kevin's last day on the Sessions team was a Friday in late July, in the hottest week of the year. He had been asked to lead Energy, and he took the Site Energy code with him, two floors up. Clearing his desk by the window took him ten minutes. I know it was ten because I had made a point of not watching.

He left two things behind. One was the box in the corner of the whiteboard. "It isn't mine to move," he said, when I asked. The other was a folder, which he put on my desk without comment: every list of stored names he had ever printed, each one signed at the bottom. Then he went upstairs with a carton under one arm. I had a sentence ready, and he was on the stairs before I got to the verb.

By August I missed the argument. Two floors is no distance, and I saw him in meetings. But nobody in a meeting takes a sentence of yours and tries to break it before he will let it stand, and I had gotten used to that. I started having both sides of it myself, at my desk. I did his side badly. My Kevin came round in about a minute, which the real one never had.

The other sites moved one by one through the summer and into the fall. In the third week of October, with the first snow on the peaks, the last of the three hundred or so went over, and Doug colored it in green on the wall map in charging operations. I had gone along to watch him do it. I felt that somebody ought to.

"Do you want to say something?"

He looked at the map for a while. "It's four chargers behind a supermarket." He capped the pen.

So by November everything ran on the new system, and at the depot it had kept every event since the December before. On the first Monday of the month there were four weeks left until Northgate renewed the depot's agreement, or didn't, on the year's record. Janet wanted eleven more sites added the same day, and that Monday she asked Matt to keep the four weeks quiet. She asked Matt and not me. I decided not to wonder about that.

The quiet lasted until Tuesday, a little after half past one.

Matt's corner is by the server cupboard, which makes it the warmest place on the floor in November, and I ate lunch there most days by then. I had a sandwich in one hand while the week's build went onto staging. One line of that build was a favor. Kevin's team had asked how many phases each car charges on, and Kevin wanted it by Friday. In more than a year I had never heard him want anything by a day. Days were what other people wanted, and he was the one who asked what they planned to skip to get there. So I had added `int? PhaseCount` to `SessionStarted`. The build was green. Kevin accepted the new golden file between two meetings. The Kevin I used to share a room with would have printed it first.

At 13:40 Matt finished his coffee and restarted the first node. He read his screen, and then he read it again.

"Your sessions have stopped. Every one that started before lunch."

I put the sandwich down on its paper. It was staging. No bus was waiting on those sessions, and I knew that, and my stomach went ahead without me. Every `SessionStarted` already in the journal had been refused, and each refusal said the same thing: a required property was missing.

"It's nullable. How is it required?"

"It says required."

We were both right. A nullable parameter with no default is still one the reader insists on, and no row we had ever stored had the property at all. I had checked that the new code could read what the new code wrote. I had never thought to hand it something from last week.

Kevin had come down from Energy to watch his field go in, and he had read the error over my shoulder. "There's nothing wrong with those rows. Give it a default, roll it again this afternoon, and I keep my Friday."

I had the yes in my mouth. It was one word of code, and he was right about the rows, and it was Kevin, asking me for something across a desk for the first time since July. I would have liked very much to hand it to him.

"No." It came out louder than I meant. "Tomorrow. And we write the rule down first, whatever the rule turns out to be, before I put anything else in that record."

A year earlier he would have said "show me" and pulled up a chair. He looked at the time.

Matt had already put last week's build back, and the morning's sessions were answering again. Nobody had touched a stored byte. The rows were what they had been at noon. All that had changed was the code that reads them, by one line, and the line was mine.

"Say that was production." Matt had waited for the two of us to finish. "It's 06:15. I've been paged. Every bus on charge started before the build. What do I read?"

"The rows. There's a name on each one, and a column of bytes."

"And what tells me what the bytes say?"

"Today's code."

"Which is what broke." He turned back to his screen. "Four weeks. She asked me yesterday."

"Friday," Kevin said, on his way out, and I couldn't tell whether he was asking.

When he had gone I took out my phone, to have something to look at. There was a message on it from Doug, which I had been failing to answer for a week. His technicians say "out of order". He wanted the board to stop saying "fault". Until that afternoon I had it down as an hour's work, some quiet morning. I marked it unread.

<!-- PART 2: before section 20.3 -->
## The story: My Friday

The Energy team's room is two floors above ours. It has a better view than the Sessions room, and a whiteboard with nothing boxed off in the corner. I had looked for one the first time I went up, and I couldn't have said what I expected him to have drawn.

On Thursday the whiteboard had an UPDATE statement on it in the Energy engineer's handwriting. Kevin had asked Matt and me to come and look at it before anybody ran it.

"It's just one UPDATE," the engineer said. "Divide by a thousand and rename the key. Where a reading says `18210350`, it says `18210.35`."

Stored readings hold the charger's register in whole watt-hours. Energy works in kilowatt-hours, and twice that month a conversion had gone out wrong by a power of ten. He wanted the journal to say what his team meant.

"Rule three." Kevin didn't turn round. "Never change a unit in place."

There were five rules, and they were a day old. He and I had written them on Wednesday, when the phase count went back in, at the end of the record this time, with a default. The second rule had cost him his Friday, since nothing would send him a phase until the release after this one. He had told me so on Wednesday, twice. And here he was a day later, quoting the third at his own engineer.

"Those are for what we write from now on. These are already written."

"The old database had a column called `status2`."

"Everybody's seen `status2`."

"Nobody ever fixed it. A column has one shape, and every row has to be in it. Here each row says which shape it's in. That reading is version one, in watt-hours, and it stays version one. New readings get a new name."

"And the old ones?"

"Get converted on the way in."

"On every read. For as long as there's a journal."

"It's a division. I'll pay for a division. Yours is one afternoon, and after it nothing we have is what a charger sent."

The engineer capped his marker and sat down.

Matt had waited through all of it with a printout on his knee. It came from the tool I had written that week, which reads the journal's rows and knows none of Ohmline's code. He had pointed it at the oldest journal there is, `OHM-SLC-0042`. Now he unfolded two pages on the table and turned them toward me.

A Friday afternoon, the first of January, among the rows carried over when the cluster took the tap. One `ReservationTakenOver`. Then a page and a half of `ChargePointHeartbeatRecorded`, a minute apart.

"Fifty-one of those. I counted. Then never again."

Kevin knew what they were. He could have said it for me in one sentence, and more gently than I was about to. He became interested in his pencil.

"Those are mine," I told the engineer, who hadn't been anywhere near it. "New Year's Day. A release candidate, which I put on from my kitchen table and took off again inside the hour, and I told nobody for three days. It stored a takeover as one event, where the model we kept says two. And once a minute it wrote down that the charger was alive." My voice stayed level. I hadn't been sure it would. "It was the most dependable thing I shipped that year."

The engineer ran a finger down the page. "Those I can delete. Nobody's going to miss a heartbeat."

"The row after them would. That's fifty-one numbers gone from the oldest journal we have, and nothing to say why."

"Matt offered in January," Kevin said. "It's still no."

"Then converting on the way in isn't enough," I said to him. "That hands on one event for one row. This row has to come out as two. Those fifty-one have to come out as nothing, and still be counted."

"Two kinds, then." He said it to the whiteboard. "And the golden file I accepted on Tuesday showed me what we write now. That's all any of them show. I want one folder with every shape we have ever stored, a file each. Every build reads every file. Nothing in it gets edited and nothing gets taken out."

"Who fills it?" the engineer asked.

I held out my hand for Matt's printout. Two of the shapes were on it.

<!-- PART 3: before section 20.8 -->
## The story: Back to 06:00

Matt phoned me before it was light on Thursday of the next week. Matt doesn't phone. I drove in with the heater still blowing cold, and when I got to his corner he had one line on the whiteboard: 06:04.

At 06:04 the bulk command that sets a site up had run for the west garage, where resurfacing has renumbered the bays. It was meant for that one site. It reached all fifty-eight garages, and each of them woke up as the west garage, with its name, its directions, its hours and its prices.

Doug's keys came along the corridor ahead of him. "I've got fifty-eight west garages," he said. "One was plenty." Kevin was down from Energy before anybody had thought to ask him.

"Run it again," Kevin said. "A site at a time, from the registry."

"The registry has what was true the day each site moved. Less one row." Doug meant `Publc`, the last of his sixteen, which AssetTrack had been about to respell since February. "My technicians have been correcting those directions ever since."

"So where are the corrections now?"

"Six this morning," Matt said. "It's the only place they still are."

Kevin got there before I did. "It's one database. It goes back for everybody. Two hundred and forty sites that did nothing wrong lose their morning."

And while the four of us stood there, every session that started at a garage was keeping the west garage's prices, because a session keeps the price it starts with.

Nobody said it was mine to decide. They stopped talking, which came to the same thing. Kevin had a team of his own to answer for. Matt, who would be the one to do it, was reading the one line on his whiteboard. Doug was looking at me.

I went through it once more. If we went back, every one of our sites lost its morning, and whatever had been started or stopped or paid for since six would have happened out in the world and nowhere in our database. I couldn't have listed all of it. If we stayed, we would be typing months of technicians' corrections back in from memory, a garage at a time, while every car that plugged in at one of them was charged the west garage's prices. I could say when the first of those would be over. I would have given a good deal, standing there, for somebody to ask me a question I could say yes to.

"We go back to 06:00. All of it, for everybody. Every site loses what it has done since six, and most of them did nothing wrong. I can tell you what time that ends. I can't tell you what time the other way ends."

"Six," Doug said. "I'll phone the garages." His keys went away down the corridor. It was as much company as I was going to get, and more than I had expected.

Matt finished his coffee. At nine he wrote RESTORE TO 06:00 across the whiteboard, and Kevin took the other pen and started a list underneath it of what would not go back with the database. Sessions started since six. Chargers, which had done what they were told and were not going to undo it.

"Add mine." Hannah had come over from Finance IT herself. "I've read your feed up to ten to nine, and I've invoiced it, and TallyPay has the money. What number is on your next session, after this?"

"The one after 06:00's," Matt said.

"Which I read three hours ago. With somebody else's session under it."

Kevin wrote "positions", and after it "Billing's" and "every phone's".

Then Sam, with a printed receipt: a driver, 07:50, at a site that had been fine all morning. "For three hours we weren't here, and we invoiced her. What do I tell her?"

I am usually good for a sentence. I looked at Kevin's list, and Kevin looked at it too. Sam gave us a decent interval and carried the receipt back to the support desk. I knew which side of the desk it would go on.

Before the database went back, Matt shut out every login that could write, one at a time. He stopped at the nodes' own.

"It can create tables. It can drop them."

"Has it?"

"No." He went on to the next one. "Until 06:04 nothing had asked that command for fifty-eight sites, either."

After that there was nothing for me to do but wait. The last time I had waited on something this size I tidied a field name to pass the afternoon, and Hannah phoned me about it that evening. I sat on my hands, more or less literally, and watched Matt's screen.

At 11:40 the database said 06:00. The garages had their names back.

I met Janet on the stairs afterward. She had asked for four quiet weeks and this was the second of them, and she didn't mention it. "Russ asked me at nine whether the quote needed refreshing. I told him to ask me on the thirtieth." She went on up.

Everything else that week got in line behind the restore, with Doug's word at the front.

The west garage, which all of it had been for, still had last month's bay numbers.
