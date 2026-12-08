from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from open_webui.env import USE_SLIM
from open_webui.retrieval.loaders.main import Loader
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject


assert USE_SLIM, 'Run this check in the MedGPT WebUI container.'
loader = Loader(
    {
        'rag.content_extraction_engine': '',
        'rag.pdf_extract_images': False,
        'rag.pdf_loader_mode': 'page',
    }
)

with TemporaryDirectory() as directory:
    path = Path(directory) / 'blank.pdf'
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    writer.write(path)
    try:
        loader.load(path.name, 'application/pdf', str(path))
    except HTTPException as error:
        assert error.status_code == 422, error
        assert 'no readable text' in error.detail, error
    else:
        raise AssertionError('A PDF with no readable text was accepted.')

    path = Path(directory) / 'partial.pdf'
    page = writer.add_blank_page(width=612, height=792)
    page[NameObject('/Resources')] = DictionaryObject(
        {
            NameObject('/Font'): DictionaryObject(
                {
                    NameObject('/F1'): DictionaryObject(
                        {
                            NameObject('/Type'): NameObject('/Font'),
                            NameObject('/Subtype'): NameObject('/Type1'),
                            NameObject('/BaseFont'): NameObject('/Helvetica'),
                        }
                    )
                }
            )
        }
    )
    contents = DecodedStreamObject()
    contents.set_data(b'BT /F1 12 Tf 20 20 Td (Synthetic report text) Tj ET')
    page.replace_contents(contents)
    writer.write(path)

    for mode in ('page', 'single'):
        loader.config['rag.pdf_loader_mode'] = mode
        docs = loader.load(path.name, 'application/pdf', str(path))
        assert len(docs) == (2 if mode == 'page' else 1), docs
        assert docs[0].metadata['pdf_unreadable_pages'] == [1], docs
        text = ' '.join(doc.page_content for doc in docs)
        assert '[PDF page 1: no readable text extracted.]' in text, text
        assert 'Synthetic report text' in text, text

print('Slim PDF loader rejected a blank PDF and preserved readable text and page markers in both modes.')
