<!-- PART 1: before section 13.1 -->
## The story: One screen

A storm came through over the weekend and took the inversion with it, and on Monday the mountains were back, white to the foot, where for most of a month there had been a gray lid. It was the cluster's first morning on the tap, and Kevin and I drove out to the depot before it was properly light, to be standing there when the night shift came back. We took two cars. Before Christmas we took one, and argued the whole way. I had his taillights in front of me for twenty minutes, long enough to compose a speech to the back of somebody's car and take it apart again. I had told him the facts on the first Monday of the year, all of them, in order. I still thought that was what an apology was. At the depot he turned in at the gate and I parked on the street side of the fence, as I always do.

At 07:40 the night shift brought forty buses back. We stood under the wall screen in the depot office with our coats on, Kevin and Matt and I. The office smelled of wet floor and the kettle, and through the window, for the first time since Christmas, I could see as far as the fence. Rachel stood with her back to the screen. She knew what was on it.

"In four weeks the new system sets my chargers," she said. She had her clipboard flat against her chest. "Before it does, I want one screen from it. Every connector at this depot, what it's doing, and how much power the site lets it draw."

I could not remember her asking us for anything before. She had corrected us, and ruled for us, and once put out a traffic cone on my account, and in four months she had never said she wanted something.

"Yes," I said, a little before I had thought about where it would come from.

In September Kevin would have remarked on that. He went on looking at the wall.

Then my phone rang, and it was Sam, and I put it on the speaker. "I've got a driver from the 06:10 route. She wants last month's sessions on her card, for an expense claim. What do I tell her?"

"That you'll call her back."

"She'll ask when," Sam said, and hung up.

Two people had asked me for two things inside a minute. I did what I had watched Linda do in rooms like this one. I let a silence go by first, which is not a thing I can normally manage. I believe I even folded my hands. Then I asked, slowly, "Whose rule is it?"

I'm afraid it was more or less her voice.

"It's a screen," Rachel said. "I'd own it if I had one."

Nobody laughed, which was decent of them. The question didn't fit. Each of them wanted a list, and nobody owns a list. I unfolded my hands and went looking for something that did have an owner. Ask for `OHM-SLC-0042` and the charge point answers for itself. "Then the screen asks every charge point in the yard, waits, and draws the answers."

"Then it's as quick as the slowest," Matt said. "Some of that yard is asleep, and has to wake up to tell you it's available. Draw it again every couple of seconds and your questions queue in the same place as a driver's `ReserveConnector`."

"And if one of them is recovering, the request gives up after five seconds." Kevin said it to the wall screen. "She doesn't get a slow board. She gets none."

"The last time everything here woke up at once, I'd restarted the node," Matt said. "This would do it for me."

"Then no screen asks a charge point anything," I said.

It was the right thing to say, and it left me with nothing. Everything we had built since September would tell you about one charger, if you knew its name. Rachel wanted the yard, and the yard was in the window behind her, filling with buses.

"Sam's driver is worse," Kevin said. "Hundreds of sessions, and nothing to find them by. Not the card. Not the site." He stopped. I know that stop. He has found something, and he is checking it for holes before anyone else can. "But the journal can be read in order. Something reads along behind, and keeps a table that looks like Rachel's screen. And another that looks like one card's month. A copy. Cheap to read, and a little behind the yard."

It was a good idea. It was also his, and he had given it to a wall screen rather than give it to me, and I stood there wanting to argue with it and unable to find the hole.

"How little?" Rachel asked.

"I don't know yet."

Matt had his mug in both hands. "Say a node dies under it halfway down the journal. Where does it start again?"

I wrote that down. It gave me something to do with my face.

A bus went past the window close enough to darken the room. Rachel had listened to all of it the way she would listen to a driver explaining a dent, and when the light came back she was looking at me.

"When?"

"A week," I said, and Kevin turned his head.

He didn't say anything. He looked at me, not for long, and then at the floor.

For one more week the only place to see every connector at once was the yard. Rachel tucked the clipboard under her arm and went out to it.

<!-- PART 2: before section 13.4 -->
## The story: The charger that was not there

On the first Wednesday of February the wall screen in the depot office was split down the middle, the old live board on the left and ours on the right. It was the screen I had promised Rachel, and it was new enough that I was still finding reasons to drive out and look at it. For about ten minutes I stood under it with a cup of the depot's coffee and thought it was the best-looking thing we had made. Rachel kept glancing from the left half to the right and back, the way you check a copy against the original.

Doug had come to see it too, and had not yet said anything against it. He counted the rows on the new board with one finger, not quite touching the glass. Then he counted them again. Then he went to the window, his keys knocking, and counted the yard.

"One out. `OHM-SLC-0043`."

Rachel stopped glancing between the halves. After that she looked at the left one.

I knew the number. It was the charger the sixth driver had held a card to in September, in the same second as the notice. It had been away at the vendor for as long as our system had been listening to the depot. It had come back on Tuesday, and Doug had registered it with the new system that afternoon, for the first time.

"I can put it through a second time," he said.

"It's registered." Kevin had his laptop open on the corner of Rachel's desk. "Once, which is the right number of times. It knows it exists. The board was never told."

The loop that fills the board from the journal was Kevin's, and last Thursday he had tidied it. It used to write the row and then note how far it had read. Now it made the note first.

"Why first?" I asked.

"Because of Sam's driver. Her session comes to 7.35 kWh. Say the loop writes that reading and the node dies before the note. It comes back, the reading arrives a second time, and if her history is a running total she claims for 14.7."

"And if it stops after the note and before the row?"

He didn't answer that. He wrote a test, standing up, bent over the corner of the desk: three events, and a write that failed once, on the second. He ran it and turned the laptop round for anyone who wanted to look. The table had received one, and then three. The note said three.

"That's Tuesday. The one in the middle was Doug's registration." His voice was level. "A doubled reading looks wrong to whoever is paying. This doesn't look like anything. There's no row there to be wrong."

What went through me then was relief, and I wish I could say it was something else. It wasn't mine. There was one zero in that box already and I had put it there. This one was his. I was ashamed of it before Doug had turned from the window. Kevin was an arm's length away, looking at his own test, and there were things I could have said to him. I didn't say any of them, the kind ones or the other kind.

Last night the box had said 7. Whether it still did was for Rachel to say, and he asked her.

"Every decision it made agreed with yours. Does the board count?"

She did not take long over it. "In three weeks I'm not supposed to be out there. The board is all I see."

"Zero," Kevin said, before anyone else had to.

Rachel looked at her watch and wrote the time down, as she does with anything that has happened. On the left half of the screen the old board went on showing every charger in the yard. Doug cleared his throat and didn't follow it with anything.

I phoned Janet. Somebody had to, and it was the one thing in that room I could do for him. She did the sum aloud while I held the phone out. "Ten more days ends on the Wednesday before Northgate's week. Then that was the last one we can afford."

Matt had waited for everyone else to finish, and now he had Tuesday's log open. "One refused write to the board's table. Three times. Same second, once from each node. Which of the three feeds the board?"

"All of them," Kevin said. "The loop starts when the program starts."

"Three loops and one note. Which of them took the event?"

"Today I can't tell you."

Rachel had written `0043` on a sticky note. She pressed it to the glass under the last row of the new board and ran her thumb along it.

"That isn't a fix," Kevin said.

"No. It's so the evening shift counts what I count."

Kevin would write the 0 himself when he got back, under the 7, the same size as the others. I knew that without having to watch. We left in two cars again, and at the light on the way downtown I could see him in his mirror, sitting very straight, not looking in it.

Janet wanted me upstairs that afternoon. There was a page on her desk that had not been there in January. It lay beside Northgate's letter in its plastic sleeve, with a crease down its length that had not quite flattened, and it had Northgate's name across the top. From where I stood I could read it upside down as far as the word "connection". It was one page. I had expected the end of the project to need more paper. Russ had the other chair, and I had begun to think of it as his.

"That's two dates," he said, to Janet, pleasantly. "This one is a number I can sign."

The first date had been mine. The second had been said aloud in that office, ten by the first Friday of February, and Friday was the day after tomorrow.

Janet pressed the speaker button and dialed. She told Irene what had changed: a charger missing from the new board, found that morning, the depot never over its limit, the count at zero. Irene let her get to the end of it.

"Who found it?"

It was her first question. She had not asked what was wrong with the loop.

Janet looked at me.

"A man counting chargers through a window," I said.

There was a short silence on the line. "I'd have counted too." I couldn't tell whether that was meant for Doug or against us, and with Irene you are not told. Then, though nobody had asked, she said that her notice would come in the week of the twenty-second, as the letter said, and that she would not say which day. "Thank you. That's what I needed."

"The week of the twenty-second," Janet said, when the line had gone. She was looking at the letter.

Russ got up then, nodded to each of us, and went. The page was still on the desk when I left. Janet had not moved it, and she had not read it again.
