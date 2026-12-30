<!-- PART 1: before section 6.1 -->
## The story: Twenty-two

Doug wiped the rating plate with his thumb. It was riveted under the cable holster, about the size of a playing card, and when the dust came off it said 22 kW.

"Twenty-two. Same as the day we bolted it to the wall."

I was holding the other twenty-two. A driver had charged here at the west garage, and at 18:05 on Tuesday she had forwarded her receipt to support. Sam had left it on my desk that morning with a question mark on it in pen and nothing else, which from Sam is a long letter. The receipt charged her for 22 kWh at 0.42 USD per kWh. Her car, she said, had taken 11.3.

It was Wednesday afternoon, the first week with the clocks back, and the light was going already. The garage is the kind of concrete that keeps the cold in. Kevin had his laptop open on the roof of Doug's car, which is desk height if you are Kevin, and I read round his elbow.

"Here's what priced it." He had the method up, `PriceEnergy(decimal kilowattHours, decimal rate)`. "And here's the call." His finger was under the first argument, `connector.MaxPower`. "That's a `decimal`. It holds 22. The connector's rating, in kilowatts. That plate."

"So somebody mistyped," Doug said.

"I typed it. I didn't mistype anything. They're both `decimal`. The compiler had nothing to say."

"You test these things."

"I tested this one." He ran it for us, and it passed, there on the roof of the car. Its fixture used 22 for the rating and 22 for the energy. "It proves that 22 is 22. I'd still stand behind that."

I enjoyed that more than was decent. For seven weeks Kevin had been exact at me, and here was a green test of his that had been billing people for the number on a plate. I had spent Monday and Tuesday on the rule I promised Janet in the yard, the one that failed at 07:40 in September. It had gone fast. It was sitting in the repository waiting for him to be impressed.

"Is she the only one?" Doug asked.

"She's the only one who checked her car. I'll have the others for Billing in the morning." Kevin scrolled back up to the call. "Until then it's the three of us."

Nobody at the garage was thinking about the depot. At 08:15 that morning Northgate had sent it a notice, and it had stayed under its limit, and Rachel's shift sheet was somewhere between there and my desk, unread.

Since we were on numbers, Doug had two more from that week. On Monday an operator at the Ogden library had typed `22 kW` into the site settings form, and the form had refused it and not said why. And a charger had sent in a meter value of `-5`.

"What did yours do with that?"

"Kept it," Kevin said. "Minus five is a perfectly good `decimal`."

Then he turned the laptop toward me, and it was my code on the screen. Monday's and Tuesday's. I hadn't known he had it open. Every number in it was a `decimal`, and he put his finger under one of them, the way he had with his own.

"Is this kilowatts?"

The parameter was called `requestedKw`. "Kilowatts."

"How do you know?"

"It says so," I said, and heard it.

"Mine had a good name too." He tipped his head at the receipt in my hand. "`kilowattHours`."

A car came up the ramp with its headlights on, and the three of us waited for it to go by as if it might be listening. I looked down my rule. I could have said what every number in it was. So could Kevin have, about his, on the day he wrote it.

"Units first," he said. "Then the rule."

He took no pleasure in saying it, which left me nothing to resent.

Nobody talked on the way back, and I did the sum I had been putting off. On Friday, in the yard, I had told Janet that the next thing we wrote would be the rule. She had told me what that bought: Linda's last five weeks, in place of Kevin's list, the one Russ liked because everything on it had a price. That was five days before, and I had spent two of them writing decimals and being pleased with myself. By morning Billing would know, and Janet hears what Billing hears. If she heard about my rule from anybody but me, I knew which piece of paper she would pick up.

So I went straight up with my coat still on, before anyone else could. Her window was dark already. I put the receipt on her desk and said it in one breath: the old system couldn't tell 22 kW from 22 kWh, my rule couldn't either, and I wanted a week to give the numbers their units before I wrote another line of it.

Janet read the receipt before she answered, question mark and all, and I filled the quiet for her. I was partway into the difference between a kilowatt and a kilowatt-hour when she lifted one finger off the desk.

"Does Kevin agree with you?"

"He said it before I did."

It was true. I had gone over it on the stairs, looking for a version in which it wasn't.

She pulled her legal pad across and wrote two lines, then turned it round so that I could read them. "Rule: week of the 16th". Under that, "Screen: Friday the 13th". She had written the second one without a flicker, and I decided not to be the person who mentioned it.

"The week comes out of the five. Northgate's review is where it was. And on that Friday I see something on a screen, whatever state it's in."

"And Linda's weeks?"

"The condition hasn't moved." She turned the pad back to face her. "The date has. Once."

That was all of it. I had come up the stairs with a speech about Linda, and I went down with the speech unused and a week gone.

Kevin was back at his desk. He had changed one number in his fixture, so that the session delivered 11.3. The test was red, as it should have been since the day he wrote it. The build still had nothing to say about the line that called `PriceEnergy`.

<!-- PART 2: before section 6.7 -->
## The story: Sixteen rows

By Monday there were three pieces of paper pinned to the whiteboard in the Sessions room: the west garage receipt, a shift sheet of Rachel's and a ticket from Sam. I had put them up in the order they reached me and meant to take them in the same order, and we were still on the first.

Under them, that morning, I ran our translator over Doug's forty rows from AssetTrack. It took one row of the export and gave back a connector's settings in our own words, or else a sentence saying why it wouldn't. Doug stood behind my chair. The Energy engineer had come down for the result and stayed by the door with his laptop shut under his arm. It was a gray morning, and we had the lights on.

"Nineteen translated," I read out. "Five skipped. Sixteen rejected."

"I need the depot in today," the engineer said. "Your rule wants a real limit to run against next week."

It was my rule he meant, and my week he was trying to save.

Doug leaned past my shoulder and read from the rejected list, the depot's own row first. "Priority 'Pubic' is neither Fleet nor Public." He didn't pause for it. He didn't pause for `Flet` either, or for a row that gave its time zone as `America/Denvr`.

"That's Denver." The engineer had come over to read it for himself. "And the first one is Public. What else could it be? You've already taken a blank as Public."

"The blank is Doug's rule. He told us to put down that he said so, and we put it down."

"Fine. This one isn't blank. It's one letter short."

I wanted to give it to him. Two weeks before, at Doug's second screen, I had wanted to mend every one of those typos on the way in, and Kevin had talked me out of it, and I had stayed talked out of it without ever feeling it. Now there was a man at my elbow offering me the depot by lunch for the price of a missing letter.

"Read it your way and it's right for months," Kevin said from his desk. "Then one day somebody goes looking for who decided a car went ahead of a bus, and it was a spelling."

"I have a site to configure today. You have a principle."

I looked at Doug. Since September that had been Doug's line, near enough, and "you" had always meant Kevin and me.

"You have a site with one row missing." Doug was talking to the engineer. "You know which row. You know why. That's more than I usually get."

The engineer looked from Doug to Kevin and back, and let it go.

The sixteen had been Doug's since October. What was new was the sentence beside each one. He read the first of them again, to himself this time, and asked me whether it did that for all of them. All sixteen, I said. He went down the list slowly. One row had a power written `3,7 kW`, and the translator declined to say what the comma meant.

"Three point seven. I asked AssetTrack for a point in that two weeks ago."

"And?" Kevin said.

"And it has a comma in it."

In six years the old system had never told Doug anything in a sentence. It wrote "status changed to 2", and he phoned Rachel to find out what had happened. He had me print the sixteen, and he stood at the printer and read the page to the bottom.

"I'll forward it as it is. I've never had anything to forward."

He folded it in three and put it in his shirt pocket. That was where he had kept Northgate's notice in September.

The engineer left with the depot's configuration, one row short.

Tuesday was the last day of the week Janet had given me, and Kevin spent it distrusting his own tests. He had thought of 22 and 22 once, he said, so what did an example prove about the cases he hadn't thought of? The night before he had installed a library that makes the cases up for you, and he hadn't trusted that since either. He gave it a law to check: run any power for any length of time, divide the energy by the same time, and the power comes back.

It failed on the first run. At 41.03 kW over 23 hours, 58 minutes and 27 seconds, what came back was 41.02 and a long row of nines.

"That's the generator. Nothing of ours does that."

I typed the same sum by hand into a test with no library in it. I wanted him to be right. The same nines came back.

Kevin looked at them for some time. "All right. It found that in one run. 393 tests. 392 pass, and one is out by a hair I can't see."

"How far out?"

It was Doug, in the doorway. He was holding a sticky note with one AssetTrack ticket number on it, for all sixteen rows.

"The twenty-seventh decimal place of a kilowatt."

"Is that wrong?"

Kevin gave it real thought. "It isn't equal."

"That's not what I asked."
