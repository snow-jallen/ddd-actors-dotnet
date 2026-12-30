<!-- PART 1: before section 1.1 -->
## The story: Forty minutes

I wasn't at the depot on Tuesday. What I have is Rachel's shift sheet, and I have read it enough times now that I can see the morning.

At 07:40 she was in the depot office watching the live board. Five cars were on charge at 38 kW each. The depot's connection is good for 200 kW and we keep 10 back, so 190 was everything we had to give, and the five of them had it.

Then two things happened in the same second. Northgate Grid, who own the wires, sent a notice: give back 40 kW for an hour. And a sixth driver held a card to connector `OHM-SLC-0043/2`.

The board did the subtraction for her. Limit 160, draw 190.

Rachel waited for the draw to come down. At 07:44 it hadn't, and she phoned Doug. He went through six chargers looking for the broken one and couldn't find it.

"They're all doing what they were told," he said.

"Then somebody told them wrong."

At 08:20 he stopped looking and turned each one down by hand. Rachel wrote both times on the sheet, and the difference, forty minutes. Then she asked him to show her how he'd done it. I keep going back to that line. She was getting ready for the next one.

On Wednesday Janet put everybody who might explain it into one meeting room. I was there because the driver app's API is mine, and somebody thought the app might have done it. It hadn't, which I enjoyed for about ten minutes.

I had been at Ohmline five years by then, and to that building I was "the app's API person". Twice I had asked to work on the charging side, which is the thing the company actually sells, and twice I had been told after the next release. That meeting room was the nearest I had come.

Northgate's penalty would be on the next invoice, Janet said. Russ, who runs Finance, had taken the chair by the door. He wrote that on a sheet of paper folded lengthwise, put the sheet in his inside pocket and left. He had heard the part that was his.

"Tell me what it did," Janet said to the rest of us.

Kevin had brought the logs, and he explained them the way you'd explain your own handwriting. "Two of my handlers ran at once. One read the five cars, scaled them down to fit 150 and saved. The other read the same five, still at 38, shared the old 190 among six and saved a moment later. Its numbers won."

"Which one is broken?"

"Neither." He put his tests on the projector, all passing. "Give either one Tuesday by itself and it does the right thing."

Nobody spoke. I can't leave a silence alone, so I was at the whiteboard before I had decided to stand up. "It's one database, and whoever saves last wins. Split it up. Three services: sessions, chargers, payments."

I had wanted to say that in front of Janet for a long time. Kevin let me finish the third box.

"Tuesday's rule," he said. "Which of your three does it live in?"

My pen went to "sessions" and stopped there, because the rule needed the chargers as well. "I'll come back to that," I said. Kevin nodded as if I had given him a date.

Janet asked what she could buy so that Tuesday didn't happen again. Kevin, naturally, had a printed list: a bigger database server, a second, monitoring that phones somebody.

The woman at the end of the table, whom I had taken for Northgate's, was Linda, a contractor on her first day. "Janet, what does Ohmline promise Northgate at the depot? One sentence."

"That the site never draws more than it is allowed."

"Kevin, which item on your list owns that sentence?"

He read down his own list, and it took him a while. "None of them. Neither handler does either. It's true as long as they don't run in the same second."

Janet folded the list and kept it. "Kevin, what can you do by Friday?"

"Stop those two saving over each other."

"Do that. Emily, from tomorrow the Sessions team is yours, and so is whatever replaces this. Kevin joins you when his fix is in."

I said yes. I was still holding the pen.

Doug had sat through all of it with his arms folded. "That'll be the third rewrite since I started. The first two never asked me anything."

"Then this one starts there," Linda said. "Emily, before you draw another box, follow one charge with Doug. Plug to receipt."

It was on the stairs that I worked out what I had been given: a rebuild I couldn't describe yet, and the man who had ended my only idea in under a minute.

<!-- PART 2: before section 1.3 -->
## The story: Three capacities

I parked my hatchback, which was eleven years old and ran on gas, on the street side of the depot fence. Doug watched me do it and said nothing, which I took for a remark.

The depot's electrical room is a cupboard that hums. By Thursday afternoon I had spent two hours behind Doug, following one charge, and I had written the word "capacity" eleven times without being sure once what I meant. So I asked the electrician at the main breaker what the depot's was.

"Two hundred kilowatts. That's the connection."

"A hundred and sixty," Doug said from the doorway. He had Tuesday's notice folded in his shirt pocket and took it out to show me. "He's telling you what's bolted to the wall. I'm telling you what we were allowed."

I wrote down both. Back at the office I asked Kevin the same thing, with Doug standing next to me, and I didn't tell him what the other two had said. I am not proud of that. I wanted, once, to know something he didn't.

"On Tuesday, 150," Kevin said. "We keep 10 back, so 150 is what there was to hand out. I wrote the allocator. It has never given anybody a share of 160."

Three people and three numbers, and not one of them wrong. I asked where the system kept it, and Kevin opened the old database. There is one `Capacity` column, with one value for each of about 300 sites.

"Which of the three is in a row?" I asked.

"Depends who filled it in. All three are in here somewhere."

"Then rename it. Today. Ten minutes, and the name stops lying."

"To what?"

I didn't have a name. He gave me a moment to notice that.

"And then there's everything that reads it," he said. "Eleven reports that I know of. There's a twelfth in Finance, which I only hear about when I break it."

"So we leave a column we know is wrong."

"It's wrong the same way every month. Rename it and it's wrong a new way, on a day I don't pick."

Doug had been working something out. "Which one did the start handler think it had on Tuesday?"

"A hundred and ninety. Mine, as it stood at 07:39."

That bothered Kevin enough to send him into the history, and for a few minutes Doug and I watched the back of his head. He found the commit where the column stopped meaning one thing. "Four years old. The message says 'fix capacity'. The author is me." He sat back. "I'd like a word with him."

It was the first time I had liked him.

"Write it down this time," Doug said. "Which word goes with which number. Before you build anything on top."

"Would you read it?" I asked.

He thought about it properly. "Nobody's shown me one before. Keep it short."

"And the decisions," Kevin said. "Somewhere the next person finds them, which isn't a commit message. I was the next person."

So the column kept its name, and I owed Doug a page. I wrote 200, 160 and 150 on a clean sheet, with Tuesday's 190 under them. By the end of the day I had one word to put beside four numbers.

That evening was a warm one, the middle of September, and I sat at my kitchen table with the window open and the sheet in front of me. I took a pen out of the glass insulator on the sill and phoned my father, who climbed poles for the power co-op in Vernal for thirty years. The insulator came from him, blue-green, off an old pole, the day I moved out. He had been retired four years by then, and he still answered the kitchen phone as if it might be dispatch.

"Walt."

"It's me."

"It's Thursday."

I told him I had been given a team. Then I told him about Tuesday, and what the thing I'd been given is supposed to do, which took longer, and he let it. My mother, after thirty years of fourth graders, would have had questions by then, but she didn't come on the line.

"How much capacity has that depot got," he said, and before I had my mouth open, "Nameplate, or what they'll let you pull?"

I looked at the sheet. That was two of my three in one breath, from a man who has never read a line of code. The third was new to him. "Ten what," he said, when I told him we kept ten back.

"Kilowatts."

"Anything trip on Tuesday."

"No."

"Then the wire was fine with it. It's the paper that minded." I heard him put his cup down. "This fellow who built the old one works for you now. How's he taking it."

I said fine. I had no idea how Kevin was taking it.

<!-- PART 3: before section 1.4 -->
## The story: A transaction around both

By nine on Friday Kevin had Tuesday as a test: a notice and a card in the same second, six cars sharing 190 kW. He turned his screen so Linda and I could watch it fail. He seemed pleased with it, the way you are pleased to finally catch the mouse.

"Two fixes," he said. "One database transaction around both handlers, so the second waits for the first. Or a version column on the allocations, so whichever saves second gets stopped."

I had been waiting since Wednesday for somebody with authority to tell him this was the wrong kind of fix. I looked at Linda.

"That works," Linda said. "While both handlers save to one database, either works. I'd ship the smaller one today."

"That's all?" I said.

"It's a good patch."

So Kevin took the version column, and by noon it was live at every site. He wrote to Janet that the sequence that occurred on Tuesday could not recur. I noticed the noun. He hadn't written that Tuesday couldn't.

Linda waited until the note had gone. "Try another one. A card and the app, on one connector, in the same second. Each reads the connector as free."

"Version column on the connector. Same fix."

"What else does a start need before the car gets any power?"

He counted on his fingers. "A good token. Power at the site. A hold on the card, at TallyPay."

"Is TallyPay inside your transaction?"

"TallyPay is an HTTP API at another company. It doesn't join things. It answers requests."

Here, I thought, was my opening. I started a list of ways to make several systems commit together, and I had two of them down when I looked up and saw that Kevin was already somewhere past me, and not enjoying it.

"Say it would join," he said. "Split up the way you wanted on Wednesday: connector, token, site power, TallyPay. Four things, and every one has to say yes before a car starts." He turned over a printout and multiplied by hand. "Each of them up 99.9 percent of the time. All four at once, about 99.6. We'd have built that on purpose. The patch is still right for today."

"For as long as it's one database," Linda said.

I crossed out my two ways. What was left in my notes was a question, so I read it out. "If it isn't a lock, and it isn't a transaction round everything, what else gives a rule one owner?"

Linda took a long time over that. "A telephone switch ran one small process for each call. No process ever shared a call's state with another."

"One per call," Kevin said. "So when two things wanted the same call..."

"That's where I stop. I know switches. I don't know chargers. Whatever plays the part of a call here has to come from the people who do."

"That isn't an answer."

"No. It's somewhere I've seen one."

I wrote "one small process per call, shares nothing" on a page and tore it out to take to lunch. Kevin had turned back to his screen, where the patch was doing exactly what he had told Janet it would. I have never seen anyone ship a fix and look so little cheered by it.

<!-- PART 4: before section 1.5 -->
## The story: Something smaller

I spent lunch reading, and came back to the Sessions room with a word older than I am: actors. Kevin and Linda were where I had left them. I drew the depot on the whiteboard as one.

"A box with a queue in front of it. It takes messages one at a time, so the notice and the card can't both go first." I wrote `UpdateStatus` on the arrow going in and stood back, fairly pleased.

"Which rule does it own?" Kevin asked. He had learned that question on Wednesday and it was his now. "Somebody sends your depot a status. Who worked out what the status ought to be?"

"Whoever sent it."

"Then that's who has the rule. Your box takes dictation."

So I put the rule inside. Next to the first box I drew a charge point that takes a start, reads the clock, checks the connector, calls TallyPay for the hold, saves the session and replies.

Kevin followed the steps with one finger. "How do I test it? It calls TallyPay. The hold is USD 40.00, I run my tests a couple of hundred times a day, and I'd like to keep my card. And when it runs twice? Things do. Is that a second hold?"

I went down the steps again myself and could not put my finger on the one that was the rule.

About three Janet came down, and she didn't sit. "Two things. Northgate has read Kevin's note. Their reviewer is a woman called Irene. Irene accepts that Tuesday's sequence is closed. She asks what other sequences could take the depot over its limit, and who at Ohmline answers for it."

"I can't list them," Kevin said. "If I could, I'd have closed them this morning. And nobody answers for it."

"She is not reassured, and I wouldn't be. The second thing is a date. Northgate reviews the depot's agreement on the first Thursday of December. That is twelve weeks, counting this one. One more draw over the limit before then and the agreement ends, which means a bigger connection or chargers switched off, and the bus operator's contract goes with them. Linda is with us for the same twelve weeks. At the review they want something that owns that sentence. Can you have it?"

"Yes," I said.

Janet looked at my two boxes. "Is that it?"

"Those are two things it isn't," Kevin said. "We found both since lunch."

She let that pass. At the door she turned. "Emily. A page, before you go home. What this company is for, in words I could say to a customer."

"Yes."

When she had gone, Linda wrote in the top left corner of the board: the site never draws more than it is allowed. Under it she wrote "Owner:" and left a line.

Kevin drew a box round the sentence and the blank, and printed DO NOT ERASE along the top. "The cleaners do the boards on Fridays." He capped the pen and turned to me. "You've said yes twice since three o'clock, and neither took you a second."

He was right, and I had nothing to say that wasn't a third one.

"So show me on something smaller than the whole system," he said. "One thing I can read all of, and run, and break."

I didn't know what the small thing was. I started with where it would live, because that I could do: an empty solution and one scratch project. By half past four it built on my laptop. Kevin pulled it, and his build failed. We both typed `dotnet --version`, and the two machines gave different answers.

"It builds on mine," I said, and heard how that sounded.

"I believe you." Kevin looked at the empty line in the box. "So far it has one owner, and it's your laptop."
