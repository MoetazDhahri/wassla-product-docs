export type ScanVerdict = 'CLEAN' | 'INFECTED';

export interface VirusScanner {
  scan(input: { bytes: Uint8Array; contentType: string }): Promise<ScanVerdict>;
}

const EICAR_MARKER = 'EICAR-STANDARD-ANTIVIRUS-TEST-FILE';

/**
 * Local scanner port. Production wires a ClamAV/partner scanner here; until a
 * scanner runs, `DocumentService` leaves every upload QUARANTINED and refuses
 * to serve it (P2-014).
 */
export class SignatureVirusScanner implements VirusScanner {
  async scan(input: { bytes: Uint8Array; contentType: string }): Promise<ScanVerdict> {
    const text = Buffer.from(input.bytes).toString('latin1');
    return text.includes(EICAR_MARKER) ? 'INFECTED' : 'CLEAN';
  }
}
