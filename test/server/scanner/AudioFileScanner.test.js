const { expect } = require('chai')
const audioFileScanner = require('../../../server/scanner/AudioFileScanner')

describe('AudioFileScanner', () => {
  describe('setBookMetadataFromAudioMetaTags', () => {
    function scan(metaTags) {
      const bookMetadata = {}
      audioFileScanner.setBookMetadataFromAudioMetaTags('Test Book', [{ metaTags }], bookMetadata, { addLog() {} })
      return bookMetadata
    }

    it('keeps the capitalization of author names from embedded tags', () => {
      const bookMetadata = scan({ tagArtist: 'ARD', tagAlbumArtist: 'ARD' })
      expect(bookMetadata.authors).to.deep.equal(['ARD'])
    })

    it('keeps the capitalization of narrator names from embedded tags', () => {
      const bookMetadata = scan({ tagComposer: 'WDR 5' })
      expect(bookMetadata.narrators).to.deep.equal(['WDR 5'])
    })
  })
})
