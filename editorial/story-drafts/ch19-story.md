<!-- PART 1: before section 19.1 -->
## The story: 409

This part belongs to Nicole more than to me, and I am telling it out of its turn. Some weeks before it begins, her team sat at a folding table in the depot's training room with a cable and a list of names and put the driver prototype onto the phones of the delivery firm's trial drivers, one phone at a time, on the date she had promised their dispatcher in September.

Then a Tuesday that spring, at 06:52. I have it from Sam's ticket, and from standing in the place afterward. One of those drivers backed her van into bay 12 of the car park under the depot, which is two floors below the last bar of signal. She scanned the label on the connector, `OHM-SLC-0042/1`, left the spend cap where it was, at USD 40, and tapped "Start charging". The app turned its circle for thirty seconds and then said "Network error". So she did what anybody would do. She walked up the stairs until her phone showed one bar, and tapped again. This time the app answered right away. It said "409 Conflict".

The following Monday Sam brought the printed ticket to the Sessions team's planning meeting, and Nicole came with it. Nobody had invited her, and nobody was going to mention that. She didn't take a chair. Sam did, and laid the ticket in the middle of the table where Kevin and I could both read it.

"She read me the number," Sam said, "and asked whether that was what it had cost her. I told her it wasn't a price." The pen came out. "What do I tell her it was?"

I knew what it was. That is not a comfortable thing to know with Nicole standing behind your chair.

"Both taps did something. The first one reached us. It started her charge and it held USD 40 on her card, and then our answer never got back down to her. The second tap went up with new ids on it, so to the charge point it was a stranger asking. And connector 1 was busy."

"Busy with what?"

"With her. With her own first charge."

"She was in her own way," Sam said, and wrote that down.

Kevin had been frowning at the ticket as if it were a test somebody else had written. "Why is the phone asking us at all? Her app is C# on .NET 11. So is the server. Put the `ChargePoint` aggregate on the phone. It decides down there with no signal, and it syncs when she finds a bar."

I thought that was pretty good. I was about to say so, which would have been a mistake, and Nicole spared me.

"All right. Two of my drivers are down there with no signal. Each of them has a copy of your charge point. They both start a charge on connector 1. What does each copy say?"

Kevin took his time. He will not hurry a sum because he dislikes where it is going. "They both say yes."

"Then they both find a bar, and your server turns one yes into a no. My app showed her a number she couldn't read. Yours would show her a word she can read, and then take it back."

"A prototype isn't meant to be in a car park at 06:52."

"And the label on yours says TEMPORARY."

He looked at her, and then at the ticket, and let it go. By then I had sat across a table from Kevin most working days since September, and it was not a thing I had often seen him do.

When the meeting broke up Nicole was waiting by the door. "Come and look at it."

We went in my car. It is twenty minutes out to the depot. I tried the weather, and then I tried asking after her team, and she answered each with one word and went back to the side window. I parked on the street side of the fence, and we walked down two floors into the cold. The lights down there buzz. A van stood on charge against the far wall with nobody near it. Bay 12 had an oil stain, a connector on a post, and on the connector a label I could have recited.

Nicole took out her phone and held it up so that I could see the top of the screen. No bars. I took mine out as well, I don't know why. It agreed with hers.

"I've been your customer since September," she said. "Name one thing that reached me before something had broken in front of a driver."

I stood in bay 12 and went looking for one. The list of things I had promised her was long, and I knew it well, having made it. The list of things that had arrived was shorter. I went down it twice and didn't find what she had asked for. I had a yes ready, as I always did, and for once it stayed where it was.

She gave me long enough to be sure. Then she put the phone away and started for the stairs.

It is two floors up to the first bar, and on the way she gave me all of them: everything I had ever sent her, in order, and in front of each one the ticket, or somebody's bad evening, that had gotten it out of me. She didn't raise her voice. In a stairwell she didn't need to. She walks fast, and I kept a step behind her and counted the stairs, because that was easier than counting the other thing.

<!-- PART 2: before section 19.3 -->
## The story: Send it twice

On a Wednesday that spring it rained from breakfast on, and I walked over to the Mobile team's corner. Nobody had sent for me. I had not gone there unasked since the morning I carried my keyboard out of it, and Nicole and I hadn't talked properly since a call in the winter that ended in the middle of a sentence. My old desk still faced hers. Somebody had been keeping cables on the chair. She was at her own, with a drawer of test phones standing open beside her knee.

"What are you going to do about bay 12?"

"Send it again." She was peeling a sticker off the back of a phone and didn't look up. "The app waits thirty seconds. If nothing has come back, it sends the same start, with the same two ids it made at the tap."

I stood there and followed a start in, in my head. It goes to what we call the journey, which is the thing that walks a single charge from the tap to the receipt, and it is the journey that puts the hold on the card. If a journey didn't keep hold of its ids, her second send was a second USD 40.

I told her so. She waited. She'd had a great deal of practice at waiting for what I said next.

"You're not saying yes."

"I'll look."

"That's new," Nicole said, and went back to the sticker.

I went back to my desk and looked. It took the rest of that day and some of the evening.

On Thursday I was at the drawer again. A charge point remembers the last 256 ids it accepted. A journey kept none.

"Don't ship the resend. Not until a journey knows its own start when it sees it a second time." Then I said the part I had practiced on the way over. "Wednesday of next week."

"That's another week of 'Network error' in bay 12. What do I get for it?"

"A page. What the app may send twice, when it stops, and what we promise back."

She took her notebook out of her bag, opened the front cover and laid it flat on the desk between us, where I could read it. She had never done that. Down the inside of the cover ran a column in her handwriting, and I was in every line of it. The top one said "API: yes, after the rebuild", with my initial and a Tuesday. Under it they went on, one yes after another. Each had the day I had said it. Not one had a day it was due. I read down the column. I remembered about half of them, and the ones I had forgotten were not the small ones.

She uncapped a pen and wrote "page" below the last line, and after it, where the others had nothing, "Wednesday". She said nothing, and I had the sense to say nothing either.

I mended my own side first. I was used to days that were handed to me. This one I had said aloud myself, in front of an open notebook, and it sat differently. By Tuesday a journey kept the id of the command that started it, and a start sent three times came back as version 1 each time. Then I wrote the page. It was one side of one sheet, and I cut it twice to keep it there. The app may resend after a network error, a 503 or a 504. It never resends after a 202, a 409 or a 422. After 24 hours it gives up.

On Wednesday I was in early, and the page was on her desk before she was. I had meant to leave it there and go. That seemed the dignified thing. I was still standing by the drawer when she came round the corner with her coat on, at her usual speed.

She read it through on her feet. "Which ticket is this for?"

"None. This got here first."

"First," she said, as if she were checking the word for faults. She found a pin and put the page up on the wall above the drawer. It hung a little crooked. Neither of us straightened it.

Kevin arrived about then, carrying his laptop open. "I came to run the test that says your app never resends after a 409. It wants the MAUI workload, an Android SDK and a JDK." He looked at Nicole as though she had arranged that. "A rule I can't run is a rumor."

Nicole laughed. It had been some time since I had heard her do it.

"Here's a rule that's mine," she said. "A driver types the code off the label and puts a letter O for the zero. Under this page that's a 422, and she gets it at the top of the ramp. It should fail down at the charger. In words."

"We have that rule on the server."

"And yours wins. Mine's a copy. But she hears about the O while she's still standing at the label."

"Put it where I can run it without a JDK, and I'll type a code wrong on purpose."

I was still on the refusals. "And when it's the server that says no? She still gets a number."

Nicole pulled a sheet from under her keyboard and turned it round to face me. One line was typed on it. "This connector is reserved for another driver."

"Our message says token."

"She hasn't got a token. She has a card and a van."

I couldn't find an answer to that, standing there. I took the sheet with me.

<!-- PART 3: before section 19.6 -->
## The story: In her pocket

One afternoon that spring Nicole had the Mobile team's corner arranged the way she wanted it, with Sam in the good chair and Kevin and me side by side on the edge of a desk, like people waiting to be seen. Late sun came in across the open drawer and showed the dust on the test phones. My page was still pinned above it, and I had brought a notebook in the hope of being asked for another. She took a phone from the drawer, held its button down until she was satisfied nothing would come of it, and handed it to Sam.

"It's flat," Sam said.

"It's playing a phone. None of this has happened. You're in bay 12, no signal. You tap Start and you put it in your pocket, and while you're carrying parcels, Android ends the app, which it's allowed to do. What has become of your tap?"

Sam looked at the dark screen. "It's gone. And I'm upstairs thinking well of you."

People looked at me then, lost things being mostly mine. For once I was hearing about one before it had happened to anybody, and I got as far as "We could". There was nothing to put after it. The page over the drawer said what the app might send twice, and this tap was never sent at all.

"We never heard from her," I said. "There's nothing on our side to mend."

"No. This one's mine." Nicole said it the way you would claim a coat. "Before the app sends anything, it writes down what she asked for. In a file, on the phone. The file outlives the app."

"And on your next build?" Kevin said. "Until we answer, that file is the only record that she asked."

"Sent first, or carried across. Never deleted. What worries me is the sending. The tap wants to send. So does a new bar, and so does a timer, and so does the app coming back to the front. Sooner or later two of them send the same command at once."

Kevin slid off the desk. "So one loop reads a queue, and everybody else leaves a note. That's the mailbox we wrote by hand in our second week. Put Akka.NET on the phone."

I liked that one as well. This time I kept it to myself.

"Two weeks ago you wanted the charge point on the phone."

"That was the rules. This is the plumbing."

"Then go and find out." She turned back to Sam, who was still in bay 12, not having been told otherwise. "You tapped Start. What should the screen say?"

"Charging."

"Are you?"

Sam considered the phone. "I asked."

"Then that's all the screen may say. Now tap Stop. The card says 'Stopping...'. Emily, your answer comes back and names version 3. Is her card at version 3 by then?"

"No. The card's a copy. It catches up when it's told."

"Then the dots stay until it has."

It was the one thing anybody needed from me that afternoon, and when she had it she went straight on. I wrote the dots down and found I didn't mind.

Sam had a question from the other end of the phone. "A driver phones me at ten about a tap at seven. What do I look at?"

That one was mine. "The trace," I said. "From when the request reached us."

"Which was whenever she found a bar. I asked about seven."

I had nothing that began at seven. Everything I had ever built started when a request arrived. Before that she was a woman with a phone in her pocket, and I had never had to think about her.

"Then it starts in her hand," Nicole said. "At the tap."

"One story." Sam turned the phone over. "I'll hold you to one."

A week later we were in the same corner. Kevin had a table, printed. Before he let anybody read it he said that none of it had been run on a phone. He said it twice, the second time to Sam. "Fully trimmed, or compiled ahead of time, Akka.NET 1.5 dies creating the actor system. And its scheduler ticks every 10 ms. In her pocket." He put the page on Nicole's desk. "The thinking, yes. The framework, no."

"You proposed it."

"And I checked it."

"So I write the loop myself."

"We did, once. It isn't long."

She pinned his table up over the drawer, beside my page. I was glad of the company.

Sam had taken the flat phone out of the drawer again, unasked, and held it out to her. "It never did tell me whether I was charging."

"It doesn't know." Nicole took it from Sam and turned it face up on her palm. "It knows you asked."

She put it back in the drawer with the others, and left the drawer open.
