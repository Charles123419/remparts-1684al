import sys; from PIL import Image
ims = [Image.open(p).convert('RGB') for p in sys.argv[2:]]; w = max(i.width for i in ims); W = Image.new('RGB', (w, sum(i.height for i in ims))); y = 0
for i in ims: W.paste(i, (0, y)); y += i.height
W.save(sys.argv[1], quality=88)
