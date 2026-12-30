<!-- PART 1: before section 12.1 -->
## The story: Why not three

By the second Tuesday of January Matt's whiteboard had a new line on it, in capitals: 05:58, 90 SECONDS. Nothing goes on that board until it has happened to him. This was last week's patch, which had rebooted the pilot's one node, and for ninety seconds no charge point had a home.

He had that morning's log on his screen. At 07:40 the night shift had come back to the depot, and forty buses had asked for connectors within ten minutes. Every request had landed on the one machine under his desk. Kevin was reading the same log for the count, which stood at 4.

I leaned on the server cupboard with my laptop open on my arm. On it was a ticket from Nicole, which I had opened several times and not answered. It asked for half an hour on a call and it said please, which Nicole does when she is keeping a record. It was the third week of the inversion, and everybody in the building had the same headache.

"Forty buses, one machine," Matt said. "Why not three? I can start two more copies this afternoon."

It seemed a fair question to me. I had assumed for a month, without once saying it aloud, that three was what one turned into when you had finished with it.

"You've started a second copy before," Kevin said.

"By accident." In December he had left one running in a terminal, and the journal's unique index had refused its row.

"The journal noticed before you did."

Kevin took the pen and drew two boxes over one cylinder. "A bus asks this one for `OHM-SLC-0042`. It has no actor for that charger, so it starts one. Another bus asks that one, which has never heard of the first. Two live actors for one charge point, both writing under one id. That index is all there is between your copies and a connector held for two drivers. I'm not leaning on it forty times in ten minutes."

I looked at the second box and felt slightly ill. One of each thing was what we had spent since September making sure of, and he had undone it with a rectangle.

"So three is worse than one."

"Three of these are."

Matt studied the boxes. He works a thing out with his mouth shut and then says it once. "Then something has to say which machine has 0042. And the other two have to believe it. Including when one goes quiet."

Kevin nodded, at Matt. He had arranged himself so that the whiteboard was in front of him and I was somewhere behind his left shoulder, and he had managed it without being rude at any point. He had said "Emily" to me twice that morning, which was twice more than he used to need.

"While you're in there," Matt said. "Sessions that ended last week. Are they still in memory?"

"Thousands," Kevin and I said, together.

He finished it to Matt. "Nothing I wrote tells them to leave."

"So my patch does." Matt wrote a second line under the first: WHO TELLS THEM TO GO. Then he emptied the mug and set it down. "What do I start this afternoon?"

"Nothing," Kevin said. "Leave the one."

<!-- PART 2: before section 12.5 -->
## The story: One bar

I answered Nicole's ticket on Thursday, by video, from my desk. I had put it off until an hour when I knew she would be traveling, and I'm not sure what I was hoping for. She was on a bus. The window behind her was the gray of the inside of an envelope, and every few seconds her picture stopped and then hurried to catch up with her voice. Matt had wheeled a chair in beside me, out of the camera's view, since whatever I agreed to would run on his machines.

We said hello like two people working from an agenda. I had sat opposite that face for three years, and I could tell that it had rehearsed.

"The old app's weekly complaint is a start sent twice," Nicole said. "The new one has a reserve button, so for once I'm ahead of the complaint. Walk it through with me. A driver in the car park under the depot taps reserve. Your server stores the reservation. The answer starts back to a phone with one bar, and the resp"

The picture stopped with her hand in the air.

Matt looked at me. I looked at the hand. Forty seconds later she was back.

"Where did I get to?"

"The answer started back."

"So you got half." She said it again, in the same words. "The response dies on its way to the phone. The app tries again."

"A second reserve for the same card and connector changes nothing."

"Usually. Now the bad morning. The app showed him an error, so he canceled, on another screen. The cancel gets through. Then the retry behind it."

And holds the bay again, for a man who has driven off. I got there a moment after she did.

"The server should just dedupe."

"Yes."

It was out before I had thought. I wrote the old API, which never did.

"Yes it should, or yes you will?"

"We will."

She looked down, below the edge of the picture, and I saw the top of a pen move.

"For how long?" Matt said, to me. "To spot the second one it has to remember the first. That's on my machines."

I worked it out aloud, which is the only way I can. Remembering the request wasn't enough. Reserve, cancel, reserve again on purpose: the first and the third say the same thing, and he meant both. So the app would have to name each tap and send that name with every retry, and each charge point would keep the last 256 names it had accepted.

"I asked how long."

"It's how many. A retry comes seconds later. An older name falls off the end and is decided again as new."

"And after I restart it?"

"It has to come back knowing them. Otherwise every patch of yours is Nicole's bad morning."

Matt didn't say whether that would do. He doesn't, until a thing has run.

I found the next hole myself, and was briefly pleased with it. Say the app sent a name the charge point had seen already, on a different request, connector 2 where the first had been connector 1. The charge point would know the name, change nothing and say yes. Nothing on my side would notice.

"So that one is mine to not do," Nicole said.

I had been typing while we talked, and by then it was a page: the same name gets the same answer, and the two places where that stops. I was proud of the page. I turned the laptop a little, as if she could read it from a bus.

"Where do I send the first request?"

"Nowhere yet. Your app talks HTTP, and nothing of ours does."

She didn't answer. Her picture was moving, so it wasn't the bus. She had brought her notebook up into the picture, shut, and laid her hand flat on the cover.

"I sat across a desk from you for three years. I covered for you twice." She said it at the same level as the rest, a little loud, for the bus. "Inside this cover there's a column of your yeses, and not one of them has a day beside it. I stood in that yard and promised a man April. I'm not asking you for a favor, Em. I'm a customer."

Nobody else has ever called me that, and she hadn't since I carried my keyboard out of her corner. She had covered for me twice, too, and I had thanked her for one of them. In September I had watched her write my first yes down, and I had taken it for a compliment.

I knew what a promise of Nicole's was like. For three years I had listened to her say Friday, across that desk, and then watched her have it on the Friday. Nobody had ever needed to keep a column on her.

I opened my mouth, and what was in it was yes. Yes, you are. Yes, of course. I heard it on its way up and shut my mouth on it, so that for once I said nothing, and I don't know what she took that for.

"Sixteen weeks, and I have a page. It's more than I had on"

The picture stopped. This time her mouth was open on the next word.

I gave it the forty seconds, and then another forty. Matt stood up and wheeled his chair back to wherever he had found it. "Buses go under things," he said. It was a long speech for Matt, and a kind one.

She didn't come back. I have never asked her which it was.

I sent the page. Then I sat with her ticket open and waited for something to tell me it had arrived, and I didn't call.

<!-- PART 3: before section 12.9 -->
## The story: Ten, on one process

What was said in Janet's office on the following Tuesday I have from Janet, who told me two days afterward, standing up, with a pen in her hand.

Kevin had climbed the stairs before she could come down them, which nobody on our floor does without being sent for. Northgate's letter was on her desk, in a plastic sleeve by then.

"It's ten," he said.

"So we switch."

"No. That is ten days of one process and a file. What we'll run is three nodes and a database server, and those have agreed with the yard for no days."

"Why did you let me count? I have come down to that box every morning."

She had. I had watched her do it: three steps into the room, the bottom number, and out again without a word to anybody.

"I don't have a good answer. I should have said on the first day what it was a count of."

She told him she couldn't put a count of tests in front of a board. This was the first number of his she could have carried upstairs, and he had come up to take it back.

"It's still my number. It starts again on Monday, from one. Ten working days is the first Friday of February, if every day agrees."

"The next date I give the board," Janet said, "I intend to keep."

That was the end of it. He had thanked her and gone down. Matt and I had been told on Tuesday afternoon, in one sentence, that the count would start again on the cluster. Nobody had told us that he had gone upstairs first and said whose doing that was. I asked how he had seemed. "Like Kevin," she said. "He'd checked it."

He had gone up there unasked and said about himself the kind of sentence he had not once said about me. For two weeks I had been grateful to him for not saying it. Hearing this, I found I would have taken the sentence.

On Thursday morning Kevin and I were both in the depot office when Rachel's phone buzzed. It was 09:20.

"Northgate. Forty back, for an hour."

It was the first notice of the probation. The old system applied it, and Rachel went out to the yard to apply the rest. On the wall, beside the live board, the pilot's comparison decided something else and commanded nothing.

I went to the window. The inversion had not lifted since Christmas, and the far end of the row of chargers was a suggestion. Rachel went down it at her usual speed, which is faster than mine, stopping at one, going on, stopping. I had watched her do this in October from the room upstairs, with a marker in my hand and a wall of brown paper behind me. Now I had my hands in my pockets, and behind me something we had built was making up its mind about the same chargers and telling nobody. Kevin didn't come to the window. He stood in front of the comparison with his pencil and took down what it decided, for the whole hour.

At 10:20 the depot had stayed under. Rachel came in with the cold on her, put on her glasses and went down the two columns beside him.

"It disagrees with you," Kevin said. "Does today count for it or against it?"

She read the pilot's column to the bottom, and then went back up and read part of it again. "It did what the rule says. I paused two cars outright. Two hands." The glasses came off. "Count it."

Nothing we had written had ever been right about a notice before, on an actual morning, with buses in the yard. I wanted to shake somebody's hand. There were two people in the room and I couldn't think how to begin with either of them.

"There's nothing to add it to," Kevin said. "The box stays at ten."

Rachel looked at him, and then at me, and went to fill the kettle.

That evening she wrote the record by hand and brought it up to Janet's office, and I came up with her. It was in blue ballpoint, with the times down the left. Rachel wouldn't sit. Janet read it standing as well, slowly, since it was going out over her signature, so that the three of us stood round a desk with two empty chairs at it.

"The new system would have left those two charging."

"The one on that screen would," Rachel said. "I'm told it isn't the one we're getting."

Janet signed it. It was after Rachel had gone, while she capped the pen, that she told me about Tuesday. I think she wanted somebody on our floor to know that he had done it.

On Friday Matt rehearsed the one we were getting: three nodes, started together, on an empty database. Kevin and I stood behind his chair, a little farther apart than we needed to. The log ran up the screen and stopped. Two of the three were dead before it had filled the screen once. Error `23505`, duplicate key. It was the first time the three had been started together.

Matt didn't touch anything for a while. "So one goes first. How do the others know it's ready?"

Nobody could tell him. What I said was that every test we owned started its actors by hand, and not one of them could have seen that. Kevin wrote it down, which that month was how he agreed with me.

By Monday there were 1,481 tests, five of them against real PostgreSQL, and the cluster took the tap, with the rows since December carried across. Rachel's line came in after her shift. Janet came down a little after that and stood where she had stood every morning, three steps into the room. The 10 was still the last thing in the box. It was the best number that had ever been written there, and it was a count of something we were not going to run.

"What do we have?"

"1,481 tests," Kevin said, and heard himself. "And one day."

He didn't erase the 10. He wrote a 1 beside it, and put the cap back on the pen.
