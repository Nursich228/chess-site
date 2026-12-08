# Google indexing queue

`gsc-queue.txt` — pages in priority order (articles first, then tools, puzzles, openings).
Every day the scheduled task takes the top lines, checks each in Search Console (URL inspection)
and clicks "Request indexing" for up to 10 pages that are not in Google yet.
Processed lines are removed from the queue and written to `gsc-log.tsv`
(date, url, result: requested / indexed / error / quota).

Rebuild the queue after big changes: `python3 /home/claude/work/seo/make_queue.py`.
