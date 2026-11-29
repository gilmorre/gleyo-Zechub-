import io
import logging
from PIL import Image, ImageOps

logger = logging.getLogger("gleyo.image_utils")


def compress_image(file_bytes: bytes, max_dimension: int = 512, quality: int = 85) -> tuple[bytes, str]:
    try:
        img = Image.open(io.BytesIO(file_bytes))

        # Bake the EXIF rotation into the actual pixels (must happen
        # BEFORE convert/save, because the EXIF tag is lost on re-save)
        img = ImageOps.exif_transpose(img)

        img = img.convert("RGB")
        img.thumbnail((max_dimension, max_dimension), Image.LANCZOS)

        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        compressed = buf.getvalue()

        logger.info(
            "compress_image success original_bytes=%s compressed_bytes=%s max_dimension=%s",
            len(file_bytes), len(compressed), max_dimension
        )
        return compressed, "image/jpeg"

    except Exception as e:
        logger.warning(
            "compress_image failed error=%s — falling back to original bytes unchanged",
            e
        )
        return file_bytes, None