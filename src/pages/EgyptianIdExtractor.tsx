import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Calculator, AlertCircle, Calendar, Hash } from "lucide-react";

interface ExtractionResult {
  dateOfBirth: string;
  age: number;
  gender: "Male" | "Female";
  governorate: string;
}

const GOVERNORATES: Record<string, string> = {
  "01": "Cairo", "02": "Alexandria", "03": "Port Said", "04": "Suez",
  "11": "Damietta", "12": "Dakahlia", "13": "Sharqia", "14": "Qalyubia",
  "15": "Kafr El Sheikh", "16": "Gharbia", "17": "Monufia", "18": "Beheira",
  "19": "Ismailia", "21": "Giza", "22": "Beni Suef", "23": "Fayoum",
  "24": "Minya", "25": "Assiut", "26": "Sohag", "27": "Qena", "28": "Aswan",
  "29": "Luxor", "31": "Red Sea", "32": "New Valley", "33": "Matrouh",
  "34": "North Sinai", "35": "South Sinai", "88": "Foreign-born",
};

/** Decode a 14-digit Egyptian National ID into DOB, age, gender, and governorate. */
function decodeEgyptianId(id: string): ExtractionResult | null {
  if (!/^\d{14}$/.test(id)) return null;

  const century = id[0] === "2" ? 1900 : 2000;
  const year = century + parseInt(id.slice(1, 3), 10);
  const month = parseInt(id.slice(3, 5), 10);
  const day = parseInt(id.slice(5, 7), 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const birth = new Date(Date.UTC(year, month - 1, day));
  if (birth.getUTCMonth() !== month - 1 || birth > new Date()) return null;

  const gov = id.slice(7, 9);
  const genderDigit = parseInt(id[12], 10);

  const now = new Date();
  let age = now.getUTCFullYear() - year;
  if (
    now.getUTCMonth() + 1 < month ||
    (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)
  ) {
    age--;
  }

  return {
    dateOfBirth: `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`,
    age,
    gender: genderDigit % 2 === 1 ? "Male" : "Female",
    governorate: GOVERNORATES[gov] || `Unknown (${gov})`,
  };
}

const EgyptianIdExtractor = () => {
  const [idNumber, setIdNumber] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExtract = () => {
    setError(null);
    setResult(null);

    const trimmed = idNumber.trim();
    if (!/^\d{14}$/.test(trimmed)) {
      setError("Please enter a valid 14-digit Egyptian National ID number.");
      return;
    }

    const decoded = decodeEgyptianId(trimmed);
    if (!decoded) {
      setError("The ID number format is invalid. Please check the digits and try again.");
      return;
    }

    setResult(decoded);
  };

  const handleClear = () => {
    setIdNumber("");
    setResult(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-background py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl mx-auto">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <Calculator className="h-6 w-6 text-primary" />
              <CardTitle>Egyptian National ID Decoder</CardTitle>
            </div>
            <CardDescription>
              Enter a 14-digit Egyptian National ID to extract the date of birth and age.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="national-id">National ID Number</Label>
              <Input
                id="national-id"
                type="text"
                inputMode="numeric"
                maxLength={14}
                placeholder="e.g. 29801011234567"
                value={idNumber}
                onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, ""))}
              />
              <p className="text-xs text-muted-foreground">
                The first 7 digits encode century, year, month, and day of birth.
              </p>
            </div>

            <div className="flex gap-3">
              <Button onClick={handleExtract}>Extract</Button>
              <Button variant="outline" onClick={handleClear}>
                Clear
              </Button>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {result && (
              <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
                <div className="flex items-center gap-3">
                  <Calendar className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm text-muted-foreground">Date of Birth</p>
                    <p className="text-lg font-semibold">{result.dateOfBirth}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Hash className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm text-muted-foreground">Age</p>
                    <p className="text-lg font-semibold">{result.age} years</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                  <div>
                    <p className="text-sm text-muted-foreground">Gender</p>
                    <p className="font-medium">{result.gender}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Governorate</p>
                    <p className="font-medium">{result.governorate}</p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default EgyptianIdExtractor;
