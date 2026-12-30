<!-- PART 1: before section D.1 -->
## The story: A login prompt

I was no use to anybody that week. On Monday I was at my desk by seven, writing the rule I had promised Janet in the yard, and it was going so well that I didn't look up until ten. So I have that morning from Matt, who tells nothing twice, and from Rachel, who tells it with the times in.

The clocks had gone back on Sunday, and at 06:10 it was still dark at the depot. The first bus backed into its bay, and its driver came across to the office holding his phone out in front of him. Every charge point in the app said "unknown". Rachel phoned Matt at home.

Matt opened his laptop on the kitchen counter, and there was nothing on it to read. The charger status service, which everybody called the prototype, read each vendor's status feed and told a driver's phone what a charger was doing. It did that from a mini PC on a shelf in the depot's electrical room, and whatever it had to say about its own health it wrote to that PC's disk and nowhere else. The PC wasn't answering him. By 06:15 he had run out of things to try from a kitchen, and he drove.

The electrical room is the size of a cupboard, and warm. The PC sat on its shelf with a strip of tape across the case that said TEMPORARY in Kevin's capitals, and its monitor showed a login prompt. Some time over the weekend it had installed an operating system update and restarted, and it had been waiting politely ever since for somebody to sign in. Nobody had noticed until the buses did.

"Who checks on it?" Matt asked.

"I look in when I walk past," Rachel said. "I check the screen's on." They both looked at the screen, which was on. "Nobody said what it should say."

She went back out to her buses. He signed in at the PC's own keyboard and started the service by hand, and that was how he found the other thing. The vendor's feed wants a key. The key was in `appsettings.json`, in full, in the team's git history, where anybody who had ever cloned the repository could read it.

By then Doug and Kevin had arrived, and Janet was on Matt's phone, propped against the monitor. Three men don't fit in that room. Doug took the doorway.

"So turn the updates off," Doug said. "It ran for months. Then it improved itself."

Kevin couldn't see what the meeting was for. "Start it and go home. It's being replaced. That's what the tape means."

"Matt," Janet said from the phone. "What do you want?"

Matt speaks last in any room, and he'd had the drive to think. He wanted three things. Somewhere to run it that would restart it when it stopped answering. No secret in a repository again. And logs he could read from home at 06:15, with his shoes off.

"Kevin. When does the rebuild put a charger on a driver's phone?"

"Months."

"How many?"

"I can't give you the number."

"Then for months this is what the drivers have." The phone slid a little way down the monitor and nobody straightened it. "Matt's list. What does it cost?"

"A week of me. Then rent."

"You have the week."

That made twice since September that Janet had sided with Matt over Kevin's shrug, and I had enjoyed the first time. Kevin, to be fair to him, didn't sulk. On Tuesday he went over to Matt's corner and offered to delete the line with the key in it, and Matt asked him who had a copy. Kevin started writing down everybody who had ever cloned the repository. He got to five names and couldn't say the list ended there. So the key had to be changed at the vendor, and Kevin made that call himself. It cost him two forms and most of an afternoon, and he didn't pass either form to anybody else.

By Thursday the prototype was running as two pods on a small cloud cluster, with the new key in a vault and in no file. Matt stopped the service on the mini PC and asked Kevin what else that PC did.

"I had two weeks to build it. I'd have to look."

So the PC stayed plugged in, humming on its shelf with the tape still on.

On Friday I came up for air and went to see what I had missed. Matt had written on his whiteboard that the cluster cost money every hour it existed, and that somebody had to stop it on the day the rebuild took over the depot. After "somebody" he had put his own name.

"Put a date on it," I said.

"Give me one."

I didn't have one. Kevin took the pen and wrote one word where the date should have gone, in capitals.
