<!-- PART 1: before section 3.1 -->
## The story: Green

I had Rachel's number in my phone, and a note on a page to ask her something, and by the last Wednesday of September I had used neither. She used mine.

"Forty-two, connector one." No hello. "It was held for the 07:52 bus. A van took it at 07:40."

I was at my desk in the Sessions room with a coffee still too hot to drink. I asked what I'd have asked anybody. "Was anything down?"

"No. Everything worked. That's why I'm calling."

She gave me the rest in order, which I have learned since is how she gives everything. At 07:40 the live board in the depot office showed `OHM-SLC-0042/1` in green, so she had no reason to look at it twice, and out in the yard a delivery firm's van plugged into it. At 07:52 the bus that was due on that connector came in and found the van. The bus went out on its route twenty minutes late, with a third of a battery.

The board got its colors from the prototype, and the prototype was Kevin's. I put Rachel on speaker and carried the phone across the room to his desk, and there was some spring in the walk.

"Held how?" Kevin said.

"Dispatch sets it. They have for a month. On the box in my electrical room with TEMPORARY on it." She stopped. I think she was deciding whether to say the next part. "The cleaners dust it now."

Kevin took that without moving. I had stopped watching him anyway. A month. For a month dispatch had been holding connectors with a word of mine. On Friday Linda had asked what that word did when somebody else's card tapped the connector. The answer was that it did nothing, and I had written myself a note to ask Rachel what it ought to do. The note was for Thursday. This was Wednesday.

"That's mine," I said. "I added it."

It was the one-line ticket. The prototype stored a connector's status as a string, so I had given it one more, `"Reserved"`, and the driver app a color to go with it, and closed the ticket feeling useful. I never went near the part that decides who may start a charge. I never asked one person at the depot what a held connector was supposed to refuse, and for five days I had known that I hadn't.

"And I approved it," Kevin said. "Four minutes. It was one string."

I would have preferred him to leave it all with me. He had the board's code open already. He scrolled to the bottom of a switch on the status and turned the screen my way. The last branch was `default:`, and it painted anything it didn't recognize as available.

"So the board was handed a word it had never heard," he said, "and painted it green."

That part was new. On Friday we had known that my label stopped nobody. Neither of us had thought to ask what it looked like on Rachel's wall.

"And the start check asks whether the connector's occupied," I said.

"And it wasn't." He opened a search box. "I'll find every place that reads the status and fix each one. It's an afternoon."

"And the next word somebody adds?"

That was Rachel. For a second I had forgotten she was there, on the desk between us.

"Then we search again."

"Did anybody search this time?"

Kevin looked at `default:` for a while. "No. Nobody knew there was anything to look for."

"I don't want an afternoon," I said, louder than I meant to. "I want a type where the compiler knows every case. Somebody adds a word, and nothing builds until every switch has said what it does about it."

"C# 15 has those. I've read four posts about them, and two say things the other two don't." He leaned toward the phone. "Rachel, I'm not putting your depot on something I've only read about."

"I'd rather you didn't. Emily, you're on my shift tomorrow. Come before the buses do."

She hung up. I had been working up to an apology, and I stood there holding the phone with most of it still in me.

Thursday was the first cold morning of the fall. I had only seen the depot in the afternoon, when it is a parking lot with cables. Before sunrise the yard lamps were on and the bays were mostly empty, and the chargers stood in their row with the screens lit. I left the hatchback on the street side of the fence and walked in with my breath going ahead of me. Halfway along the row, in front of connector one of `OHM-SLC-0042`, stood an orange traffic cone. Beside the cone stood a woman a good deal shorter than her voice.

I had practiced in the car. It came out the way those things do regardless: that I was sorry about the bus, that the ticket had only been one line, that I'd had a note to ask her about it and had been saving it for my shift, which was today, so in a way.

I stopped there. Rachel had let me get to the end.

"Dispatch held it again last night," she said. "A van driver can't see my board. A cone they can see." She squared it up with the side of her shoe. "It has worked every day so far."

"How many days is that?"

"One."

At 07:40 the night buses began coming back, and for a while there was nothing for me to do except stay out of the way. I stood by the office door with my hands up my sleeves and watched her work the row. Nobody had told the drivers who I was. One of them nodded to me anyway, on the chance that I mattered.

At 07:52 the bus came in. Rachel walked out in front of it, picked the cone up, and stood with it on her hip while the driver backed into the bay.

Between arrivals we sat in the depot office. She made tea, and put a second mug in front of me without asking how I took it. I turned over one of her shift sheets and drew a connector the way the prototype kept one. A status, which is a string. A session id, which may be empty. An error code, which may be empty. Then I asked what she had seen out there with her own eyes.

She gave it to me on her fingers. Free. Occupied, with a session. Faulted, with a code.

"Free, with a session," I said.

"Then it isn't free."

"Faulted, with a session and no code."

"No." She pulled the sheet round and studied my drawing. "Can my board show me that?"

"Nothing stops it."

She looked up at the wall screen, where that morning every connector was the color it ought to be. I looked at the top of my page for the day. "Reserved: ask Rachel" had been sitting there since Friday.

"A connector that's held," I said. "What should it refuse?"

"They're the fleet's buses. Ask me with the fleet manager in the room and you'll get an answer you can keep."

<!-- PART 2: before section 3.7 -->
## The story: Fifteen minutes

Kevin spent what was left of that week writing down what he believed about the language, one belief to a test, in a new project beside the old ones in `learn`. His second belief was wrong. He copied a perfectly good power value with `with { Value = -5m }`, and the copy came back holding minus five, having gone nowhere near the check he had written to stop it. He ran it twice before he told me. By then the margin of Rachel's shift sheet was a type, `ConnectorStatus`, with her three cases in it under the prototype's names.

On Friday I came back from lunch and found him sitting very still. A test was running on one screen. His phone was propped against the other, showing a stopwatch.

"Is it stuck?"

"It's waiting. A hold runs out after fifteen minutes. I'm testing that it does."

"So the test takes..."

"Fifteen minutes. Then I change a line and run it again."

I watched the stopwatch with him for a few seconds. It is hard not to. "Who said fifteen?"

"I did. I needed a number."

So nobody at the depot had been asked about that either. I added it to the things I had to ask Rachel, and fixed the part I could reach from where I stood, which was the waiting. I handed the code a clock that a test can set. Kevin moved it on 14 minutes, and the hold had not run out. He moved it one minute more, and it had. Both answers were back before he could lift his hand from the keys. He reached over and stopped the stopwatch at 14:31.

"I was nearly there," he said, and canceled the run. He had been sitting like that since before I went to lunch. I didn't ask how many times.

By half past three we had 121 tests and none failing, and I had begun to think about my weekend. I had been right about the type on Wednesday, and I wanted to finish the week the same way. "That's it, then. Unions for the status, the errors, every command. ADR 0003 gets one sentence and we're gone by five."

"ADR 0003 is a question, and it's mine. Does a thing arrive as what I sent? Nothing in those tests has been sent anywhere."

He turned on the setting that pushes every message through the serializer, as though each one had crossed a network, and told a small actor that a connector was occupied by `session-a`. Then he asked the actor what it had been told.

The status came back empty. No session, no case. No error either.

"The board would paint that green," I said.

"It left as occupied and arrived as nothing. And no exception."

Two days after the bus, I had been about to write a second way of doing that into a decision record and go home. I looked at the clock over the door and let five o'clock go.

"You were right not to take my word for it."

"I didn't take mine either."

He said it to the screen and went on typing. I fetched my chair and brought it round to his side of the desk.

Sixteen tests later we had the answer, and it ran to more than a sentence. A union for a value that stays inside the process. A closed record for anything that gets sent.

Linda looked in a little before five, read the ADR standing up, and asked what we had.

"137 tests," Kevin said. "Last Friday it was 46."

I pointed out the one small project that sat outside `learn`, the first code either of us had written that was meant to stay. I wanted her to like it.

"So you have tools. And a runtime, from last week. Whose words are in them?"

I opened the status type to show her and ended up reading it myself, top to bottom, with her question in my head. `Available`, `Occupied` and `Faulted` had come over from the prototype, which made them Kevin's. Rachel says "free". `"Reserved"` was mine, and Rachel says "held". Fifteen minutes was Kevin, needing a number.

"Ours," I said.

Linda didn't say whether that was a good answer or a bad one. "Where do the people who would know talk to each other?"

"The operations call. Mondays at 09:00. Paula runs it from a list."

"Could I listen?"

"You'd have to ask Paula. It's her call."

"Then I'll ask Paula."

On Sunday at six the phone rang, as it does.

"It's your dad."

I gave him the week, or a version of it. A bus had gone out late on Wednesday on account of a label in the software. A connector that was being kept for the bus had shown up as free, and a van took it. The woman who runs the early shift had phoned to tell us. Told that way it had nobody's name in it.

"Anybody hurt."

"No. It left twenty minutes late, on a third of a battery."

"It make its run on that."

I didn't know. It had not crossed my mind to ask anybody. "I think so."

The phone cord slapped the wall at his end, which is him sitting down. "What'd the woman at the depot do."

"She put out a traffic cone."

Nothing came down the line. The last of the sun was on the neighbor's carport. I moved the pens around in the insulator on the sill, one at a time, and kept my mouth shut, which with my father takes some effort.

"I'd like her," he said.

I didn't tell him whose label it was. Then there was a click and my mother was on the bedroom extension, wanting to know whether I'd be home for Thanksgiving, because she was ordering the bird that week and it made a difference to the size.

"Yes," I said.

"I'll let you two talk," she said, and the line stayed open.
