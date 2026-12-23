# The photos of the tests, from the pictures that come with Windows 11. They are not ours: tests/photos stays on this computer (.gitignore)
import pathlib
from PIL import Image
S = pathlib.Path('C:/Windows/SystemApps/MicrosoftWindows.Client.CBS_cw5n1h2txyewy/DesktopSpotlight/Assets/Images'); D = pathlib.Path(__file__).parent / 'photos'; D.mkdir(exist_ok=True)
for i in range(4): Image.open(S / f'image_{i}.jpg').convert('RGB').resize((1920, 1080), Image.LANCZOS).save(D / f'p{i}.png')
Image.open(S / 'image_1.jpg').convert('RGB').resize((6000, 4000), Image.BICUBIC).save(D / 'big.jpg', quality=90)
