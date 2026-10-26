#include <stdio.h>
#include <stdlib.h>  /*http://127.0.0.1:5002*/
#include <string.h>

/*MERGE SORT  (Divide & Conquer)*/
void merge(int arr[], int indices[], int l, int m, int r) {
    int i, j, k;
    int n1 = m - l + 1;
    int n2 = r - m;

    int *L    = malloc(n1 * sizeof(int));
    int *R    = malloc(n2 * sizeof(int));
    int *LIdx = malloc(n1 * sizeof(int));
    int *RIdx = malloc(n2 * sizeof(int));

    for (i = 0; i < n1; i++) { L[i] = arr[l + i];     LIdx[i] = indices[l + i]; }
    for (j = 0; j < n2; j++) { R[j] = arr[m + 1 + j]; RIdx[j] = indices[m + 1 + j]; }

    i = 0; j = 0; k = l;
    while (i < n1 && j < n2) {
        if (L[i] <= R[j]) { arr[k] = L[i]; indices[k] = LIdx[i]; i++; }
        else               { arr[k] = R[j]; indices[k] = RIdx[j]; j++; }
        k++;
    }
    while (i < n1) { arr[k] = L[i]; indices[k] = LIdx[i]; i++; k++; }
    while (j < n2) { arr[k] = R[j]; indices[k] = RIdx[j]; j++; k++; }

    free(L); free(R); free(LIdx); free(RIdx);
}

void mergeSort(int arr[], int indices[], int l, int r) {
    if (l < r) {
        int m = (l + r) / 2;
        mergeSort(arr, indices, l, m);
        mergeSort(arr, indices, m + 1, r);
        merge(arr, indices, l, m, r);
    }
}

/*DYNAMIC PROGRAMMING  (single day best trade)*/
int dp(int prices[], int n, int *buyDay, int *sellDay) {
    int minPrice  = prices[0];
    int maxProfit = 0;
    int minDay    = 0;
    *buyDay  = 0;
    *sellDay = 0;

    for (int i = 1; i < n; i++) {
        int profit = prices[i] - minPrice;
        if (profit > maxProfit) {
            maxProfit = profit;
            *buyDay   = minDay;
            *sellDay  = i;
        }
        if (prices[i] < minPrice) {
            minPrice = prices[i];
            minDay   = i;
        }
    }
    return maxProfit;
}

/*GREEDY  (unlimited trades)*/
int greedy(int prices[], int n) {
    int totalProfit = 0;
    for (int i = 1; i < n; i++) {
        if (prices[i] > prices[i - 1])
            totalProfit += prices[i] - prices[i - 1];
    }
    return totalProfit;
}

/*MAIN reads prices from args, runs all algorithms, prints JSON to stdout*/

int main(int argc, char *argv[]) {
    if (argc < 3) {
        printf("{\"error\": \"not enough prices\"}\n");
        return 1;
    }

    int n = argc - 1;
    int *prices  = malloc(n * sizeof(int));
    int *sorted  = malloc(n * sizeof(int));
    int *indices = malloc(n * sizeof(int));

    for (int i = 0; i < n; i++) {
        prices[i]  = atoi(argv[i + 1]);
        sorted[i]  = prices[i];
        indices[i] = i;
    }

    /*Merge Sort*/
    mergeSort(sorted, indices, 0, n - 1);
    int lowest  = sorted[0];
    int highest = sorted[n - 1];
    int trend   = (prices[n - 1] >= prices[0]) ? 1 : 0; /* 1=bullish 0=bearish */

    /*DP*/
    int buyDay, sellDay;
    int maxProfit = dp(prices, n, &buyDay, &sellDay);

    /*Greedy*/
    int multiProfit = greedy(prices, n);

    /*Print JSON*/
    printf("{\n");
    printf("  \"lowest\": %d,\n", lowest);
    printf("  \"highest\": %d,\n", highest);
    printf("  \"trend\": \"%s\",\n", trend ? "Bullish" : "Bearish");
    printf("  \"buyDay\": %d,\n", buyDay);
    printf("  \"sellDay\": %d,\n", sellDay);
    printf("  \"buyPrice\": %d,\n", prices[buyDay]);
    printf("  \"sellPrice\": %d,\n", prices[sellDay]);
    printf("  \"maxProfit\": %d,\n", maxProfit);
    printf("  \"multiProfit\": %d,\n", multiProfit);

    /* sorted array */
    printf("  \"sorted\": [");
    for (int i = 0; i < n; i++) {
        printf("%d", sorted[i]);
        if (i < n - 1) printf(", ");
    }
    printf("],\n");

    /* original prices (for graph) */
    printf("  \"prices\": [");
    for (int i = 0; i < n; i++) {
        printf("%d", prices[i]);
        if (i < n - 1) printf(", ");
    }
    printf("]\n");
    printf("}\n");

    free(prices); free(sorted); free(indices);
    return 0;
}
