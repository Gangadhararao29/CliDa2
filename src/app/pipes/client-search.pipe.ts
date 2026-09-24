import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'clientsSearch',
  standalone: false, // This pipe is not standalone, it should be declared in a module
})
export class ClientsSearchPipe implements PipeTransform {
  private readonly approxRangePercent = 0.1;

  private parsePrincipalSearch(searchText: string) {

    const match = searchText.match(
      /^((?:~|>=|<=|>|<|=)?)(\d+(?:\.\d+)?)(k|l)?$/i,
    );

    if (!match) {
      return null;
    }

    const [, operator = '', amountText, suffix = ''] = match;
    const numericValue = Number(amountText);

    if (Number.isNaN(numericValue)) {
      return null;
    }

    let amount = numericValue;
    const suffixLower = suffix.toLowerCase();

    if (suffixLower === 'k') {
      amount *= 1000;
    } else if (suffixLower === 'l') {
      amount *= 100000;
    }

    if (operator === '~') {
      return {
        operator,
        amount,
        min: amount * (1 - this.approxRangePercent),
        max: amount * (1 + this.approxRangePercent),
      };
    }

    return { operator, amount };
  }

  private matchesPrincipalComparison(record, principalSearch) {
    if (!record || !principalSearch) {
      return false;
    }

    const principalValue = Math.abs(Number(record.principal));
    if (Number.isNaN(principalValue)) {
      return false;
    }

    const { operator, amount, min, max } = principalSearch;

    switch (operator) {
      case '>':
        return principalValue > amount;
      case '<':
        return principalValue < amount;
      case '>=':
        return principalValue >= amount;
      case '<=':
        return principalValue <= amount;
      case '~':
        return principalValue >= min && principalValue <= max;
      default:
        return principalValue == amount;
    }
  }

  private matchesTextSearch(record, searchText: string) {
    const name = record?.data?.name;
    return !!name && name.toLowerCase().includes(searchText.toLowerCase());
  }

  private matchesYearOrInterest(record, searchValue: string, searchNum: number) {
    try {
      if (searchNum >= 2000 && searchNum <= 3000) {
        // const startYear = new Date(record.startDate).getFullYear();
        if (String(record.startDate).includes(searchValue)) {
          return true;
        }
      }

      return record.principal == searchNum || record.interest == searchNum;
    } catch {
      return false;
    }
  }

  transform(clientsArray, searchText) {
    if (!clientsArray || !searchText) {
      return clientsArray;
    }

    const searchValue = String(searchText).trim().toLowerCase();
    const principalSearch = this.parsePrincipalSearch(searchValue);
    const searchNum = Number.parseFloat(searchValue);

    return clientsArray.filter((client) => {
      if (this.matchesTextSearch(client, searchValue)) {
        return true;
      }

      const records = client?.data?.data ?? [];
      if (
        principalSearch &&
        records.some((record) =>
          this.matchesPrincipalComparison(record, principalSearch),
        )
      ) {
        return true;
      }

      if (!Number.isNaN(searchNum)) {
        return records.some((record) =>
          this.matchesYearOrInterest(record, searchValue, searchNum),
        );
      }

      return false;
    });
  }
}
