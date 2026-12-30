<!-- PART 1: before section B.1 -->
## The story: Starting session

On the last Tuesday of September Kevin came back from Janet's office at lunchtime, unwrapped the sandwich he ate every day and got through it at his screen without a word. I gave it until he had finished. Then I went down the floor to the support desk, where a stack of tickets had come to rest on the left-hand side, and asked Sam.

I had been in neither room, Monday's or Tuesday's, so what follows is Sam's. Sam tells a story the way you would read out a meter. I had come to hear how Kevin took it, and I got the readings.

On Monday morning Sam had gone to Matt's desk by the server cupboard with a fan of printed tickets. The driver app was saying "Could not start" on some connectors at `slc-depot`. Not all of them, and not every time. The first ticket was stamped 07:40, which is when the depot's buses start plugging in.

"07:40," Matt said. "It would be."

"What do I tell them?"

"To try again."

"They did. That's what the tickets are."

Matt finished what was in his mug, Sam said, and then opened a remote session on the mini PC in the depot's electrical room. That was where the charger status service ran, which everyone called the prototype. It had one console window, and the window was full of the same two words, over and over, from one line of its source: `Console.WriteLine("starting session")`.

"Which connector?" Sam asked.

"It doesn't say. Or whether it started."

Sam went back to the phones. At 08:25, knowing no more than that, Matt restarted the service. The errors stopped. The window of two words was the only thing the service had ever said about itself, and it went with the process.

"It's gone quiet," Sam came back to tell him. "What was it?"

"Ask me something I can look up."

"So what was it?" I said.

Sam laid a hand flat on the stack of tickets. They were still on the left.

On Tuesday Janet had the three of them upstairs: Matt, Sam with the tickets, and Kevin because the service was his.

"Is it fixed?"

"It's stopped," Matt said.

"Will it happen again?"

"I can't say what happened in between. So I can't say."

Janet made it forty-five minutes, first ticket to last. How much of that was the restart?

"Under one. The rest was Sam finding out it wasn't one driver's phone, and me reading that screen. I want a week on it."

"A week," Kevin said, "on a service we're replacing. The tape on its case says TEMPORARY. That's my handwriting."

Janet asked how long it had said that.

"Five months."

And when was it replaced?

That question was about my work, and it had gone to Kevin, who can't make up a date. I have watched him try, and it is like watching somebody try to sneeze. I would have had one out before she finished asking, and Janet would have kept it.

"Not this month," he said.

Matt had let all of this go past him. "It doesn't wake you."

Sam said Kevin thought about that for a while. "No. It doesn't."

"Take the week," Janet told Matt. "What do I get for it?"

"Next time, which connector and how many, while it's still going on. Nothing I add will tell you about yesterday."

I made Sam go back over the end of it, and got it again in the same words. Janet had picked Matt's week over Kevin's objection, with the tickets on the desk between them. I walked back to the Sessions room in a better mood than a team lead ought to be in about her own team, and said nothing to Kevin about any of it.

On Friday I saw what Matt had done with his week so far, because Kevin wheeled his chair over to Matt's corner and I went after him. Matt's whiteboard had a list on it, of everything he hadn't been able to answer on Monday: WHICH CONNECTOR. WHAT BECAME OF THE START. HOW MANY, AND SINCE WHEN. He had a copy of the service on his own machine by then, and Kevin wanted to see one start from the inside. Matt showed him a trace with two bars, the request and the start inside it. Then Kevin put the mailbox we had written by hand in `learn/` behind a request.

"We wrote that one ourselves," I told Matt. "There's nothing in it you can't read." I had sold it to Kevin with that sentence.

The start worked, and the trace had one bar.

"And inside the mailbox?" Kevin said.

"Nothing I can see."

Kevin kept his eyes on the one bar. Matt uncapped his pen and started a second list, of what his dashboard couldn't show him. He wrote one word at the top of it: MAILBOX.
