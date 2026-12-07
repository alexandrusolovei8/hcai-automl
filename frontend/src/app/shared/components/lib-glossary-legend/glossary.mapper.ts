import { GlossaryTermsDTO, GlossaryTerms } from '../../../core/interfaces/glossary.interface';

export class GlossaryMapper {
  static toGlossaryTermsDomain(dto: GlossaryTermsDTO): GlossaryTerms {
    return {
      term: dto.term,
      definition: dto.definition,
    };
  }
  static toGlossaryTermsDomainList(dtoList: GlossaryTermsDTO[]): GlossaryTerms[] {
    return dtoList.map((dto) => GlossaryMapper.toGlossaryTermsDomain(dto));
  }
}
