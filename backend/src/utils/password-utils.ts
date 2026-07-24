import crypto from "crypto";

/**
 * Generate a secure random temporary password
 * Contains uppercase, lowercase, digits, and special characters
 */
export function generateTempPassword(length: number = 12): string {
	const uppercase = "ABCDEFGHJKLMNPQRSTUVWXYZ";
	const lowercase = "abcdefghjkmnpqrstuvwxyz";
	const digits = "23456789";
	const special = "!@#$%&*";
	const allChars = uppercase + lowercase + digits + special;

	// Ensure at least one of each type
	let password = "";
	password += uppercase[crypto.randomInt(uppercase.length)];
	password += lowercase[crypto.randomInt(lowercase.length)];
	password += digits[crypto.randomInt(digits.length)];
	password += special[crypto.randomInt(special.length)];

	// Fill remaining length with random chars
	for (let i = password.length; i < length; i++) {
		password += allChars[crypto.randomInt(allChars.length)];
	}

	// Shuffle the password characters
	const shuffled = password
		.split("")
		.sort(() => crypto.randomInt(3) - 1)
		.join("");

	return shuffled;
}
